class AuthUser {
  const AuthUser({
    required this.id,
    required this.githubId,
    required this.username,
    required this.displayName,
    required this.avatarUrl,
    required this.email,
    required this.authMethod,
    required this.hasPrivateScope,
    required this.createdAt,
  });

  final String id;
  final String githubId;
  final String username;
  final String? displayName;
  final String? avatarUrl;
  final String? email;
  final String authMethod;
  final bool hasPrivateScope;
  final String createdAt;

  factory AuthUser.fromJson(Map<String, dynamic> json) {
    return AuthUser(
      id: json['id'] as String,
      githubId: json['githubId'] as String,
      username: json['username'] as String,
      displayName: json['displayName'] as String?,
      avatarUrl: json['avatarUrl'] as String?,
      email: json['email'] as String?,
      authMethod: json['authMethod'] as String,
      hasPrivateScope: json['hasPrivateScope'] as bool? ?? false,
      createdAt: json['createdAt'] as String,
    );
  }
}

class AuthConfig {
  const AuthConfig({
    required this.oauthConfigured,
    required this.patEnabled,
    required this.mobileRedirectScheme,
  });

  final bool oauthConfigured;
  final bool patEnabled;
  final String mobileRedirectScheme;

  factory AuthConfig.fromJson(Map<String, dynamic> json) {
    return AuthConfig(
      oauthConfigured: json['oauthConfigured'] as bool? ?? false,
      patEnabled: json['patEnabled'] as bool? ?? true,
      mobileRedirectScheme: json['mobileRedirectScheme'] as String? ?? 'issuepilot',
    );
  }
}

class GitHubAvailableRepo {
  const GitHubAvailableRepo({
    required this.githubRepoId,
    required this.owner,
    required this.name,
    required this.fullName,
    required this.description,
    required this.defaultBranch,
    required this.isPrivate,
    required this.htmlUrl,
    required this.primaryLanguage,
    required this.starsCount,
    required this.forksCount,
    required this.openIssuesCount,
    required this.topics,
    required this.updatedAt,
  });

  final int githubRepoId;
  final String owner;
  final String name;
  final String fullName;
  final String? description;
  final String defaultBranch;
  final bool isPrivate;
  final String htmlUrl;
  final String? primaryLanguage;
  final int starsCount;
  final int forksCount;
  final int openIssuesCount;
  final List<String> topics;
  final String updatedAt;

  factory GitHubAvailableRepo.fromJson(Map<String, dynamic> json) {
    return GitHubAvailableRepo(
      githubRepoId: (json['githubRepoId'] as num).toInt(),
      owner: json['owner'] as String,
      name: json['name'] as String,
      fullName: json['fullName'] as String,
      description: json['description'] as String?,
      defaultBranch: json['defaultBranch'] as String,
      isPrivate: json['isPrivate'] as bool? ?? false,
      htmlUrl: json['htmlUrl'] as String,
      primaryLanguage: json['primaryLanguage'] as String?,
      starsCount: (json['starsCount'] as num?)?.toInt() ?? 0,
      forksCount: (json['forksCount'] as num?)?.toInt() ?? 0,
      openIssuesCount: (json['openIssuesCount'] as num?)?.toInt() ?? 0,
      topics: (json['topics'] as List<dynamic>? ?? const []).cast<String>(),
      updatedAt: json['updatedAt'] as String,
    );
  }
}

class RepoLanguageStat {
  const RepoLanguageStat({
    required this.language,
    required this.bytes,
    required this.percentage,
  });

  final String language;
  final int bytes;
  final double percentage;

  factory RepoLanguageStat.fromJson(Map<String, dynamic> json) {
    return RepoLanguageStat(
      language: json['language'] as String,
      bytes: (json['bytes'] as num).toInt(),
      percentage: (json['percentage'] as num).toDouble(),
    );
  }
}

class ConnectedRepository {
  const ConnectedRepository({
    required this.id,
    required this.userId,
    required this.githubRepoId,
    required this.owner,
    required this.name,
    required this.fullName,
    required this.description,
    required this.defaultBranch,
    required this.isPrivate,
    required this.htmlUrl,
    required this.primaryLanguage,
    required this.starsCount,
    required this.forksCount,
    required this.openIssuesCount,
    required this.topics,
    required this.indexStatus,
    required this.indexedBranch,
    required this.indexedCommitSha,
    required this.indexedChunksCount,
    required this.lastIndexedAt,
    required this.indexError,
    required this.lastSyncedAt,
  });

  final String id;
  final String userId;
  final int githubRepoId;
  final String owner;
  final String name;
  final String fullName;
  final String? description;
  final String defaultBranch;
  final bool isPrivate;
  final String htmlUrl;
  final String? primaryLanguage;
  final int starsCount;
  final int forksCount;
  final int openIssuesCount;
  final List<String> topics;
  final String indexStatus;
  final String? indexedBranch;
  final String? indexedCommitSha;
  final int indexedChunksCount;
  final String? lastIndexedAt;
  final String? indexError;
  final String? lastSyncedAt;

  factory ConnectedRepository.fromJson(Map<String, dynamic> json) {
    return ConnectedRepository(
      id: json['id'] as String,
      userId: json['userId'] as String,
      githubRepoId: (json['githubRepoId'] as num).toInt(),
      owner: json['owner'] as String,
      name: json['name'] as String,
      fullName: json['fullName'] as String,
      description: json['description'] as String?,
      defaultBranch: json['defaultBranch'] as String,
      isPrivate: json['isPrivate'] as bool? ?? false,
      htmlUrl: json['htmlUrl'] as String,
      primaryLanguage: json['primaryLanguage'] as String?,
      starsCount: (json['starsCount'] as num?)?.toInt() ?? 0,
      forksCount: (json['forksCount'] as num?)?.toInt() ?? 0,
      openIssuesCount: (json['openIssuesCount'] as num?)?.toInt() ?? 0,
      topics: (json['topics'] as List<dynamic>? ?? const []).cast<String>(),
      indexStatus: json['indexStatus'] as String? ?? 'pending',
      indexedBranch: json['indexedBranch'] as String?,
      indexedCommitSha: json['indexedCommitSha'] as String?,
      indexedChunksCount: (json['indexedChunksCount'] as num?)?.toInt() ?? 0,
      lastIndexedAt: json['lastIndexedAt'] as String?,
      indexError: json['indexError'] as String?,
      lastSyncedAt: json['lastSyncedAt'] as String?,
    );
  }
}

class RepoTreeEntry {
  const RepoTreeEntry({
    required this.path,
    required this.name,
    required this.type,
    required this.sha,
    required this.size,
  });

  final String path;
  final String name;
  final String type;
  final String sha;
  final int? size;

  factory RepoTreeEntry.fromJson(Map<String, dynamic> json) {
    return RepoTreeEntry(
      path: json['path'] as String,
      name: json['name'] as String,
      type: json['type'] as String,
      sha: json['sha'] as String,
      size: (json['size'] as num?)?.toInt(),
    );
  }
}

class RepoTreeResponse {
  const RepoTreeResponse({
    required this.repositoryId,
    required this.branch,
    required this.commitSha,
    required this.truncated,
    required this.fromCache,
    required this.fetchedAt,
    required this.totalEntries,
    required this.entries,
  });

  final String repositoryId;
  final String branch;
  final String commitSha;
  final bool truncated;
  final bool fromCache;
  final String fetchedAt;
  final int totalEntries;
  final List<RepoTreeEntry> entries;

  factory RepoTreeResponse.fromJson(Map<String, dynamic> json) {
    return RepoTreeResponse(
      repositoryId: json['repositoryId'] as String,
      branch: json['branch'] as String,
      commitSha: json['commitSha'] as String? ?? '',
      truncated: json['truncated'] as bool? ?? false,
      fromCache: json['fromCache'] as bool? ?? false,
      fetchedAt: json['fetchedAt'] as String,
      totalEntries: (json['totalEntries'] as num?)?.toInt() ?? 0,
      entries: (json['entries'] as List<dynamic>? ?? const [])
          .map((e) => RepoTreeEntry.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}

class RepoBranch {
  const RepoBranch({
    required this.name,
    required this.commitSha,
    required this.isProtected,
  });

  final String name;
  final String commitSha;
  final bool isProtected;

  factory RepoBranch.fromJson(Map<String, dynamic> json) {
    return RepoBranch(
      name: json['name'] as String,
      commitSha: json['commitSha'] as String,
      isProtected: json['protected'] as bool? ?? false,
    );
  }
}

class RepoContributor {
  const RepoContributor({
    required this.login,
    required this.avatarUrl,
    required this.htmlUrl,
    required this.contributions,
  });

  final String login;
  final String avatarUrl;
  final String htmlUrl;
  final int contributions;

  factory RepoContributor.fromJson(Map<String, dynamic> json) {
    return RepoContributor(
      login: json['login'] as String,
      avatarUrl: json['avatarUrl'] as String? ?? '',
      htmlUrl: json['htmlUrl'] as String? ?? '',
      contributions: (json['contributions'] as num?)?.toInt() ?? 0,
    );
  }
}

class RepoDetailsResponse {
  const RepoDetailsResponse({
    required this.repository,
    required this.languageStats,
    required this.branches,
    required this.contributors,
    required this.keyFiles,
  });

  final ConnectedRepository repository;
  final List<RepoLanguageStat> languageStats;
  final List<RepoBranch> branches;
  final List<RepoContributor> contributors;
  final List<String> keyFiles;

  factory RepoDetailsResponse.fromJson(Map<String, dynamic> json) {
    return RepoDetailsResponse(
      repository: ConnectedRepository.fromJson(
        json['repository'] as Map<String, dynamic>,
      ),
      languageStats: (json['languageStats'] as List<dynamic>? ?? const [])
          .map((e) => RepoLanguageStat.fromJson(e as Map<String, dynamic>))
          .toList(),
      branches: (json['branches'] as List<dynamic>? ?? const [])
          .map((e) => RepoBranch.fromJson(e as Map<String, dynamic>))
          .toList(),
      contributors: (json['contributors'] as List<dynamic>? ?? const [])
          .map((e) => RepoContributor.fromJson(e as Map<String, dynamic>))
          .toList(),
      keyFiles: (json['keyFiles'] as List<dynamic>? ?? const []).cast<String>(),
    );
  }
}

class RepoFileContent {
  const RepoFileContent({
    required this.path,
    required this.name,
    required this.sha,
    required this.size,
    required this.encoding,
    required this.content,
    required this.isBinary,
    required this.isTooLarge,
    required this.htmlUrl,
  });

  final String path;
  final String name;
  final String sha;
  final int size;
  final String encoding;
  final String? content;
  final bool isBinary;
  final bool isTooLarge;
  final String htmlUrl;

  factory RepoFileContent.fromJson(Map<String, dynamic> json) {
    return RepoFileContent(
      path: json['path'] as String,
      name: json['name'] as String,
      sha: json['sha'] as String,
      size: (json['size'] as num).toInt(),
      encoding: json['encoding'] as String,
      content: json['content'] as String?,
      isBinary: json['isBinary'] as bool? ?? false,
      isTooLarge: json['isTooLarge'] as bool? ?? false,
      htmlUrl: json['htmlUrl'] as String,
    );
  }
}

class IndexingJobInfo {
  const IndexingJobInfo({
    required this.id,
    required this.repositoryId,
    required this.branch,
    required this.status,
    required this.totalFiles,
    required this.processedFiles,
    required this.totalChunks,
    required this.errorMessage,
  });

  final String id;
  final String repositoryId;
  final String branch;
  final String status;
  final int totalFiles;
  final int processedFiles;
  final int totalChunks;
  final String? errorMessage;

  factory IndexingJobInfo.fromJson(Map<String, dynamic> json) {
    return IndexingJobInfo(
      id: json['id'] as String,
      repositoryId: json['repositoryId'] as String,
      branch: json['branch'] as String,
      status: json['status'] as String,
      totalFiles: (json['totalFiles'] as num?)?.toInt() ?? 0,
      processedFiles: (json['processedFiles'] as num?)?.toInt() ?? 0,
      totalChunks: (json['totalChunks'] as num?)?.toInt() ?? 0,
      errorMessage: json['errorMessage'] as String?,
    );
  }
}

class RepositoryIndexStatusResponse {
  const RepositoryIndexStatusResponse({
    required this.repositoryId,
    required this.indexStatus,
    required this.indexedBranch,
    required this.indexedCommitSha,
    required this.indexedChunksCount,
    required this.lastIndexedAt,
    required this.indexError,
    required this.latestJob,
  });

  final String repositoryId;
  final String indexStatus;
  final String? indexedBranch;
  final String? indexedCommitSha;
  final int indexedChunksCount;
  final String? lastIndexedAt;
  final String? indexError;
  final IndexingJobInfo? latestJob;

  factory RepositoryIndexStatusResponse.fromJson(Map<String, dynamic> json) {
    return RepositoryIndexStatusResponse(
      repositoryId: json['repositoryId'] as String,
      indexStatus: json['indexStatus'] as String? ?? 'pending',
      indexedBranch: json['indexedBranch'] as String?,
      indexedCommitSha: json['indexedCommitSha'] as String?,
      indexedChunksCount: (json['indexedChunksCount'] as num?)?.toInt() ?? 0,
      lastIndexedAt: json['lastIndexedAt'] as String?,
      indexError: json['indexError'] as String?,
      latestJob: json['latestJob'] != null
          ? IndexingJobInfo.fromJson(json['latestJob'] as Map<String, dynamic>)
          : null,
    );
  }
}

class CodeCitation {
  const CodeCitation({
    required this.filePath,
    required this.startLine,
    required this.endLine,
    required this.language,
    required this.symbolName,
    required this.snippet,
    required this.score,
  });

  final String filePath;
  final int startLine;
  final int endLine;
  final String? language;
  final String? symbolName;
  final String snippet;
  final double score;

  factory CodeCitation.fromJson(Map<String, dynamic> json) {
    return CodeCitation(
      filePath: json['filePath'] as String,
      startLine: (json['startLine'] as num).toInt(),
      endLine: (json['endLine'] as num).toInt(),
      language: json['language'] as String?,
      symbolName: json['symbolName'] as String?,
      snippet: json['snippet'] as String? ?? '',
      score: (json['score'] as num?)?.toDouble() ?? 0.0,
    );
  }
}

class QaMessage {
  const QaMessage({
    required this.id,
    required this.repositoryId,
    required this.role,
    required this.content,
    required this.citations,
    required this.model,
    required this.createdAt,
  });

  final String id;
  final String repositoryId;
  final String role;
  final String content;
  final List<CodeCitation> citations;
  final String? model;
  final String createdAt;

  factory QaMessage.fromJson(Map<String, dynamic> json) {
    return QaMessage(
      id: json['id'] as String,
      repositoryId: json['repositoryId'] as String,
      role: json['role'] as String,
      content: json['content'] as String,
      citations: (json['citations'] as List<dynamic>? ?? const [])
          .map((e) => CodeCitation.fromJson(e as Map<String, dynamic>))
          .toList(),
      model: json['model'] as String?,
      createdAt: json['createdAt'] as String,
    );
  }
}

class GitHubIssueLabel {
  const GitHubIssueLabel({
    required this.name,
    required this.color,
    required this.description,
  });

  final String name;
  final String color;
  final String? description;

  factory GitHubIssueLabel.fromJson(Map<String, dynamic> json) {
    return GitHubIssueLabel(
      name: json['name'] as String,
      color: json['color'] as String? ?? '6366f1',
      description: json['description'] as String?,
    );
  }
}

class GitHubIssueItem {
  const GitHubIssueItem({
    required this.number,
    required this.title,
    required this.body,
    required this.state,
    required this.htmlUrl,
    required this.authorLogin,
    required this.authorAvatarUrl,
    required this.labels,
    required this.commentsCount,
    required this.assigneeCount,
    required this.isAssigned,
    required this.difficultyHint,
    required this.beginnerScore,
    required this.hasAiAnalysis,
    required this.createdAt,
    required this.updatedAt,
  });

  final int number;
  final String title;
  final String? body;
  final String state;
  final String htmlUrl;
  final String authorLogin;
  final String? authorAvatarUrl;
  final List<GitHubIssueLabel> labels;
  final int commentsCount;
  final int assigneeCount;
  final bool isAssigned;
  final String difficultyHint;
  final int beginnerScore;
  final bool hasAiAnalysis;
  final String createdAt;
  final String updatedAt;

  factory GitHubIssueItem.fromJson(Map<String, dynamic> json) {
    return GitHubIssueItem(
      number: (json['number'] as num).toInt(),
      title: json['title'] as String,
      body: json['body'] as String?,
      state: json['state'] as String? ?? 'open',
      htmlUrl: json['htmlUrl'] as String,
      authorLogin: json['authorLogin'] as String? ?? 'ghost',
      authorAvatarUrl: json['authorAvatarUrl'] as String?,
      labels: (json['labels'] as List<dynamic>? ?? const [])
          .map((e) => GitHubIssueLabel.fromJson(e as Map<String, dynamic>))
          .toList(),
      commentsCount: (json['commentsCount'] as num?)?.toInt() ?? 0,
      assigneeCount: (json['assigneeCount'] as num?)?.toInt() ?? 0,
      isAssigned: json['isAssigned'] as bool? ?? false,
      difficultyHint: json['difficultyHint'] as String? ?? 'intermediate',
      beginnerScore: (json['beginnerScore'] as num?)?.toInt() ?? 50,
      hasAiAnalysis: json['hasAiAnalysis'] as bool? ?? false,
      createdAt: json['createdAt'] as String,
      updatedAt: json['updatedAt'] as String,
    );
  }
}

class GitHubIssueComment {
  const GitHubIssueComment({
    required this.id,
    required this.authorLogin,
    required this.authorAvatarUrl,
    required this.body,
    required this.htmlUrl,
    required this.createdAt,
  });

  final int id;
  final String authorLogin;
  final String? authorAvatarUrl;
  final String body;
  final String htmlUrl;
  final String createdAt;

  factory GitHubIssueComment.fromJson(Map<String, dynamic> json) {
    return GitHubIssueComment(
      id: (json['id'] as num).toInt(),
      authorLogin: json['authorLogin'] as String? ?? 'ghost',
      authorAvatarUrl: json['authorAvatarUrl'] as String?,
      body: json['body'] as String? ?? '',
      htmlUrl: json['htmlUrl'] as String,
      createdAt: json['createdAt'] as String,
    );
  }
}

class IssueBreakdown {
  const IssueBreakdown({
    required this.id,
    required this.repositoryId,
    required this.issueNumber,
    required this.difficulty,
    required this.difficultyReason,
    required this.problemSummary,
    required this.likelyArea,
    required this.whatToInvestigate,
    required this.implementationPlan,
    required this.validationSteps,
    required this.citations,
    required this.model,
    required this.updatedAt,
  });

  final String id;
  final String repositoryId;
  final int issueNumber;
  final String difficulty;
  final String difficultyReason;
  final String problemSummary;
  final String likelyArea;
  final List<String> whatToInvestigate;
  final List<String> implementationPlan;
  final List<String> validationSteps;
  final List<CodeCitation> citations;
  final String? model;
  final String updatedAt;

  factory IssueBreakdown.fromJson(Map<String, dynamic> json) {
    return IssueBreakdown(
      id: json['id'] as String,
      repositoryId: json['repositoryId'] as String,
      issueNumber: (json['issueNumber'] as num).toInt(),
      difficulty: json['difficulty'] as String,
      difficultyReason: json['difficultyReason'] as String,
      problemSummary: json['problemSummary'] as String,
      likelyArea: json['likelyArea'] as String,
      whatToInvestigate:
          (json['whatToInvestigate'] as List<dynamic>? ?? const []).cast<String>(),
      implementationPlan:
          (json['implementationPlan'] as List<dynamic>? ?? const []).cast<String>(),
      validationSteps:
          (json['validationSteps'] as List<dynamic>? ?? const []).cast<String>(),
      citations: (json['citations'] as List<dynamic>? ?? const [])
          .map((e) => CodeCitation.fromJson(e as Map<String, dynamic>))
          .toList(),
      model: json['model'] as String?,
      updatedAt: json['updatedAt'] as String,
    );
  }
}

class IssueDetailResponse {
  const IssueDetailResponse({
    required this.issue,
    required this.comments,
    required this.analysis,
  });

  final GitHubIssueItem issue;
  final List<GitHubIssueComment> comments;
  final IssueBreakdown? analysis;

  factory IssueDetailResponse.fromJson(Map<String, dynamic> json) {
    return IssueDetailResponse(
      issue: GitHubIssueItem.fromJson(json['issue'] as Map<String, dynamic>),
      comments: (json['comments'] as List<dynamic>? ?? const [])
          .map((e) => GitHubIssueComment.fromJson(e as Map<String, dynamic>))
          .toList(),
      analysis: json['analysis'] != null
          ? IssueBreakdown.fromJson(json['analysis'] as Map<String, dynamic>)
          : null,
    );
  }
}
