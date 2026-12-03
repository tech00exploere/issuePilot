import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:issuepilot_mobile/services/api_client.dart';

void main() {
  test('getAuthConfig parses mobile redirect scheme and OAuth state', () async {
    final client = MockClient((req) async {
      expect(req.url.toString(), 'http://10.0.2.2:4000/api/auth/config');
      return http.Response(
        jsonEncode({
          'oauthConfigured': false,
          'patEnabled': true,
          'mobileRedirectScheme': 'issuepilot',
        }),
        200,
      );
    });

    final api = IssuePilotApiClient(
      baseUrl: 'http://10.0.2.2:4000/api',
      httpClient: client,
    );

    final cfg = await api.getAuthConfig();
    expect(cfg.oauthConfigured, isFalse);
    expect(cfg.patEnabled, isTrue);
    expect(cfg.mobileRedirectScheme, 'issuepilot');
  });

  test('loginWithPat stores JWT token and parses user', () async {
    final client = MockClient((req) async {
      if (req.url.path.endsWith('/auth/pat')) {
        return http.Response(
          jsonEncode({
            'token': 'jwt_abc_123',
            'user': {
              'id': 'u1',
              'githubId': '42',
              'username': 'techexploere',
              'displayName': 'Tech Exploere',
              'avatarUrl': null,
              'email': 'priyanshu2507.rjs@gmail.com',
              'authMethod': 'pat',
              'hasPrivateScope': true,
              'createdAt': '2026-12-03T10:00:00.000Z',
            },
          }),
          200,
        );
      }
      expect(req.headers['Authorization'], 'Bearer jwt_abc_123');
      return http.Response(jsonEncode({'repositories': []}), 200);
    });

    final api = IssuePilotApiClient(
      baseUrl: 'http://localhost:4000/api',
      httpClient: client,
    );

    final auth = await api.loginWithPat('ghp_valid_token_example');
    expect(auth.user.username, 'techexploere');
    expect(auth.token, 'jwt_abc_123');

    final repos = await api.listConnectedRepositories();
    expect(repos, isEmpty);
  });

  test('askCodebaseQuestion parses answer and line citations', () async {
    final client = MockClient((req) async {
      return http.Response(
        jsonEncode({
          'userMessage': {
            'id': 'm1',
            'repositoryId': 'r1',
            'role': 'user',
            'content': 'How does auth work?',
            'citations': [],
            'model': null,
            'createdAt': '2026-12-03T10:00:00.000Z',
          },
          'assistantMessage': {
            'id': 'm2',
            'repositoryId': 'r1',
            'role': 'assistant',
            'content': 'Auth uses JWT Bearer tokens in `auth.middleware.ts:30-45`.',
            'citations': [
              {
                'filePath': 'src/middleware/auth.middleware.ts',
                'startLine': 30,
                'endLine': 45,
                'language': 'TypeScript',
                'symbolName': 'requireAuth',
                'snippet': 'export async function requireAuth() {}',
                'score': 0.94,
              }
            ],
            'model': 'gemini-2.5-flash',
            'createdAt': '2026-12-03T10:00:01.000Z',
          },
        }),
        200,
      );
    });

    final api = IssuePilotApiClient(
      baseUrl: 'http://localhost:4000/api',
      httpClient: client,
      authToken: 'jwt_abc_123',
    );

    final res = await api.askCodebaseQuestion('r1', 'How does auth work?');
    expect(res.assistantMessage.citations, hasLength(1));
    expect(res.assistantMessage.citations.first.startLine, 30);
    expect(res.assistantMessage.citations.first.endLine, 45);
  });

  test('listRepositoryIssues and analyzeRepositoryIssue parse Phase 3 responses', () async {
    final client = MockClient((req) async {
      if (req.url.path.endsWith('/issues')) {
        return http.Response(
          jsonEncode({
            'issues': [
              {
                'number': 12,
                'title': 'Fix IPv6 host split',
                'body': 'IPv6 targets with brackets fail.',
                'state': 'open',
                'htmlUrl': 'https://github.com/TwiN/gatus/issues/12',
                'authorLogin': 'dev',
                'authorAvatarUrl': null,
                'labels': [
                  {'name': 'good first issue', 'color': '7057ff', 'description': null}
                ],
                'commentsCount': 1,
                'assigneeCount': 0,
                'isAssigned': false,
                'difficultyHint': 'beginner',
                'beginnerScore': 88,
                'hasAiAnalysis': false,
                'createdAt': '2026-12-01T10:00:00Z',
                'updatedAt': '2026-12-02T10:00:00Z',
              }
            ],
          }),
          200,
        );
      }

      return http.Response(
        jsonEncode({
          'analysis': {
            'id': 'a1',
            'repositoryId': 'r1',
            'issueNumber': 12,
            'difficulty': 'beginner',
            'difficultyReason': 'Isolated parsing bug.',
            'problemSummary': 'IPv6 bracket parsing fails on port split.',
            'likelyArea': 'SSH target parser',
            'whatToInvestigate': ['Inspect target parser logic'],
            'implementationPlan': ['Reproduce bug', 'Add regression test'],
            'validationSteps': ['Run go test ./...'],
            'citations': [],
            'model': 'gemini-2.5-flash',
            'updatedAt': '2026-12-03T10:00:00Z',
          },
        }),
        200,
      );
    });

    final api = IssuePilotApiClient(
      baseUrl: 'http://localhost:4000/api',
      httpClient: client,
      authToken: 'jwt_abc_123',
    );

    final issues = await api.listRepositoryIssues('r1', filter: 'beginner');
    expect(issues, hasLength(1));
    expect(issues.first.difficultyHint, 'beginner');
    expect(issues.first.beginnerScore, 88);

    final breakdown = await api.analyzeRepositoryIssue('r1', 12);
    expect(breakdown.difficulty, 'beginner');
    expect(breakdown.implementationPlan, hasLength(2));
  });
}
