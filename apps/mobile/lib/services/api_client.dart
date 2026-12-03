import 'dart:convert';

import 'package:http/http.dart' as http;

import '../models/models.dart';

class ApiException implements Exception {
  ApiException(this.statusCode, this.message);

  final int statusCode;
  final String message;

  @override
  String toString() => message;
}

class IssuePilotApiClient {
  IssuePilotApiClient({
    required String baseUrl,
    http.Client? httpClient,
    String? authToken,
  })  : _baseUrl = _normalizeBaseUrl(baseUrl),
        _httpClient = httpClient ?? http.Client() {
    _authToken = authToken;
  }

  String _baseUrl;
  final http.Client _httpClient;
  String? _authToken;

  String get baseUrl => _baseUrl;
  String? get authToken => _authToken;

  void setBaseUrl(String nextBaseUrl) {
    _baseUrl = _normalizeBaseUrl(nextBaseUrl);
  }

  void setAuthToken(String? token) {
    _authToken = token;
  }

  static String _normalizeBaseUrl(String url) {
    return url.trim().replaceAll(RegExp(r'/+$'), '');
  }

  String buildGitHubOAuthStartUrl({
    required bool includePrivate,
    required String redirectUri,
  }) {
    final uri = Uri.parse('$_baseUrl/auth/github').replace(
      queryParameters: {
        'private': includePrivate ? 'true' : 'false',
        'redirect_uri': redirectUri,
      },
    );
    return uri.toString();
  }

  Future<Map<String, dynamic>> _requestJson(
    String method,
    String path, {
    Map<String, String>? queryParameters,
    Object? body,
    bool requireAuth = true,
  }) async {
    var uri = Uri.parse('$_baseUrl$path');
    if (queryParameters != null && queryParameters.isNotEmpty) {
      uri = uri.replace(queryParameters: queryParameters);
    }

    final headers = <String, String>{
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    if (requireAuth && _authToken != null && _authToken!.isNotEmpty) {
      headers['Authorization'] = 'Bearer $_authToken';
    }

    final encodedBody = body != null ? jsonEncode(body) : null;

    late http.Response response;
    switch (method) {
      case 'GET':
        response = await _httpClient.get(uri, headers: headers);
        break;
      case 'POST':
        response = await _httpClient.post(uri, headers: headers, body: encodedBody);
        break;
      case 'DELETE':
        response = await _httpClient.delete(uri, headers: headers, body: encodedBody);
        break;
      default:
        throw ArgumentError('Unsupported HTTP method: $method');
    }

    Map<String, dynamic> decoded = const {};
    if (response.body.isNotEmpty) {
      final parsed = jsonDecode(response.body);
      if (parsed is Map<String, dynamic>) {
        decoded = parsed;
      }
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      final message = decoded['message']?.toString() ??
          'Request failed with status ${response.statusCode}';
      throw ApiException(response.statusCode, message);
    }

    return decoded;
  }

  Future<Map<String, dynamic>> checkHealth() {
    return _requestJson('GET', '/health', requireAuth: false);
  }

  Future<AuthConfig> getAuthConfig() async {
    final json = await _requestJson('GET', '/auth/config', requireAuth: false);
    return AuthConfig.fromJson(json);
  }

  Future<AuthUser?> getCurrentUser() async {
    if (_authToken == null || _authToken!.isEmpty) return null;
    try {
      final json = await _requestJson('GET', '/auth/me');
      return AuthUser.fromJson(json['user'] as Map<String, dynamic>);
    } on ApiException catch (e) {
      if (e.statusCode == 401) return null;
      rethrow;
    }
  }

  Future<({AuthUser user, String token})> loginWithPat(String token) async {
    final json = await _requestJson(
      'POST',
      '/auth/pat',
      body: {'token': token},
      requireAuth: false,
    );
    final jwt = json['token'] as String;
    _authToken = jwt;
    return (
      user: AuthUser.fromJson(json['user'] as Map<String, dynamic>),
      token: jwt,
    );
  }

  Future<void> logout() async {
    try {
      await _requestJson('POST', '/auth/logout');
    } finally {
      _authToken = null;
    }
  }

  Future<List<GitHubAvailableRepo>> listAvailableGitHubRepos({
    String search = '',
    int page = 1,
  }) async {
    final query = <String, String>{
      'page': '$page',
      'perPage': '30',
    };
    if (search.trim().isNotEmpty) {
      query['search'] = search.trim();
    }
    final json = await _requestJson(
      'GET',
      '/repositories/github/available',
      queryParameters: query,
    );
    return (json['repositories'] as List<dynamic>? ?? const [])
        .map((e) => GitHubAvailableRepo.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<List<ConnectedRepository>> listConnectedRepositories() async {
    final json = await _requestJson('GET', '/repositories');
    return (json['repositories'] as List<dynamic>? ?? const [])
        .map((e) => ConnectedRepository.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<ConnectedRepository> connectRepository(String repository) async {
    final json = await _requestJson(
      'POST',
      '/repositories/connect',
      body: {'repository': repository},
    );
    return ConnectedRepository.fromJson(json['repository'] as Map<String, dynamic>);
  }

  Future<RepoDetailsResponse> getRepositoryDetails(String repositoryId) async {
    final json = await _requestJson('GET', '/repositories/$repositoryId');
    return RepoDetailsResponse.fromJson(json);
  }

  Future<RepoTreeResponse> getRepositoryTree(
    String repositoryId, {
    String? branch,
    bool refresh = false,
    String? path,
  }) async {
    final query = <String, String>{};
    if (branch != null && branch.isNotEmpty) query['branch'] = branch;
    if (refresh) query['refresh'] = 'true';
    if (path != null) query['path'] = path;

    final json = await _requestJson(
      'GET',
      '/repositories/$repositoryId/tree',
      queryParameters: query,
    );
    return RepoTreeResponse.fromJson(json);
  }

  Future<RepoFileContent> getRepositoryFile(
    String repositoryId,
    String path, {
    String? ref,
  }) async {
    final query = <String, String>{'path': path};
    if (ref != null && ref.isNotEmpty) query['ref'] = ref;
    final json = await _requestJson(
      'GET',
      '/repositories/$repositoryId/file',
      queryParameters: query,
    );
    return RepoFileContent.fromJson(json['file'] as Map<String, dynamic>);
  }

  Future<({ConnectedRepository repository, RepoTreeResponse tree})> syncRepository(
    String repositoryId, {
    String? branch,
  }) async {
    final query = <String, String>{};
    if (branch != null && branch.isNotEmpty) query['branch'] = branch;
    final json = await _requestJson(
      'POST',
      '/repositories/$repositoryId/sync',
      queryParameters: query,
    );
    return (
      repository: ConnectedRepository.fromJson(
        json['repository'] as Map<String, dynamic>,
      ),
      tree: RepoTreeResponse.fromJson(json['tree'] as Map<String, dynamic>),
    );
  }

  Future<ContributionsDashboardResponse> getContributionsDashboard({
    String? repoId,
  }) async {
    final query = <String, String>{};
    if (repoId != null && repoId.isNotEmpty) {
      query['repoId'] = repoId;
    }
    final json = await _requestJson(
      'GET',
      '/contributions',
      queryParameters: query.isEmpty ? null : query,
    );
    return ContributionsDashboardResponse.fromJson(json);
  }

  Future<TrackedContribution> trackIssue({
    String? repositoryId,
    required String repoFullName,
    required int issueNumber,
    required String issueTitle,
    required String issueUrl,
    String status = 'working_on',
    String? notes,
    int? prNumber,
    String? prUrl,
  }) async {
    final payload = <String, dynamic>{
      'repoFullName': repoFullName,
      'issueNumber': issueNumber,
      'issueTitle': issueTitle,
      'issueUrl': issueUrl,
      'status': status,
    };
    if (repositoryId != null && repositoryId.isNotEmpty) {
      payload['repositoryId'] = repositoryId;
    }
    if (notes != null && notes.trim().isNotEmpty) {
      payload['notes'] = notes.trim();
    }
    if (prNumber != null && prNumber > 0) {
      payload['prNumber'] = prNumber;
    }
    if (prUrl != null && prUrl.trim().isNotEmpty) {
      payload['prUrl'] = prUrl.trim();
    }

    final json = await _requestJson(
      'POST',
      '/contributions/track',
      body: payload,
    );
    return TrackedContribution.fromJson(
      json['contribution'] as Map<String, dynamic>,
    );
  }

  Future<void> removeTrackedContribution(String contributionId) async {
    await _requestJson('DELETE', '/contributions/$contributionId');
  }

  Future<RepositoryPullRequestsResponse> listRepositoryPullRequests(
    String repositoryId, {
    String state = 'all',
  }) async {
    final json = await _requestJson(
      'GET',
      '/repositories/$repositoryId/pulls',
      queryParameters: {'state': state},
    );
    return RepositoryPullRequestsResponse.fromJson(json);
  }

  Future<void> disconnectRepository(String repositoryId) async {
    await _requestJson('DELETE', '/repositories/$repositoryId');
  }

  Future<RepositoryIndexStatusResponse> startRepositoryIndexing(
    String repositoryId, {
    String? branch,
  }) async {
    final json = await _requestJson(
      'POST',
      '/repositories/$repositoryId/index',
      body: branch != null && branch.isNotEmpty ? {'branch': branch} : const {},
    );
    return RepositoryIndexStatusResponse.fromJson(json);
  }

  Future<RepositoryIndexStatusResponse> getRepositoryIndexStatus(
    String repositoryId,
  ) async {
    final json = await _requestJson('GET', '/repositories/$repositoryId/index/status');
    return RepositoryIndexStatusResponse.fromJson(json);
  }

  Future<List<QaMessage>> listQaMessages(String repositoryId) async {
    final json = await _requestJson('GET', '/repositories/$repositoryId/qa');
    return (json['messages'] as List<dynamic>? ?? const [])
        .map((e) => QaMessage.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<({QaMessage userMessage, QaMessage assistantMessage})> askCodebaseQuestion(
    String repositoryId,
    String question,
  ) async {
    final json = await _requestJson(
      'POST',
      '/repositories/$repositoryId/ask',
      body: {'question': question},
    );
    return (
      userMessage: QaMessage.fromJson(json['userMessage'] as Map<String, dynamic>),
      assistantMessage: QaMessage.fromJson(
        json['assistantMessage'] as Map<String, dynamic>,
      ),
    );
  }

  Future<void> clearQaMessages(String repositoryId) async {
    await _requestJson('DELETE', '/repositories/$repositoryId/qa');
  }

  Future<List<GitHubIssueItem>> listRepositoryIssues(
    String repositoryId, {
    String filter = 'all',
    String sort = 'recommended',
    String search = '',
  }) async {
    final query = <String, String>{
      'filter': filter,
      'sort': sort,
    };
    if (search.trim().isNotEmpty) {
      query['search'] = search.trim();
    }

    final json = await _requestJson(
      'GET',
      '/repositories/$repositoryId/issues',
      queryParameters: query,
    );
    return (json['issues'] as List<dynamic>? ?? const [])
        .map((e) => GitHubIssueItem.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<IssueDetailResponse> getRepositoryIssueDetail(
    String repositoryId,
    int issueNumber,
  ) async {
    final json = await _requestJson(
      'GET',
      '/repositories/$repositoryId/issues/$issueNumber',
    );
    return IssueDetailResponse.fromJson(json);
  }

  Future<IssueBreakdown> analyzeRepositoryIssue(
    String repositoryId,
    int issueNumber, {
    bool refresh = false,
  }) async {
    final json = await _requestJson(
      'POST',
      '/repositories/$repositoryId/issues/$issueNumber/analyze',
      queryParameters: refresh ? {'refresh': 'true'} : null,
    );
    return IssueBreakdown.fromJson(json['analysis'] as Map<String, dynamic>);
  }
}
