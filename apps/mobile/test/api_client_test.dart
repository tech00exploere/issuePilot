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
}
