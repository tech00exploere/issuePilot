export type AuthMethod = 'oauth' | 'pat';

export type RepositoryIndexStatus = 'pending' | 'indexing' | 'ready' | 'failed';

export type IndexingJobStatus = 'queued' | 'processing' | 'completed' | 'failed';

export interface AuthUser {
  id: string;
  githubId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  email: string | null;
  authMethod: AuthMethod;
  hasPrivateScope: boolean;
  createdAt: string;
}

export interface AuthConfig {
  oauthConfigured: boolean;
  patEnabled: boolean;
  mobileRedirectScheme: string;
}

export interface GitHubAvailableRepo {
  githubRepoId: number;
  owner: string;
  name: string;
  fullName: string;
  description: string | null;
  defaultBranch: string;
  isPrivate: boolean;
  htmlUrl: string;
  primaryLanguage: string | null;
  starsCount: number;
  forksCount: number;
  openIssuesCount: number;
  topics: string[];
  updatedAt: string;
}

export interface RepoLanguageStat {
  language: string;
  bytes: number;
  percentage: number;
}

export interface ConnectedRepository {
  id: string;
  userId: string;
  githubRepoId: number;
  owner: string;
  name: string;
  fullName: string;
  description: string | null;
  defaultBranch: string;
  isPrivate: boolean;
  htmlUrl: string;
  primaryLanguage: string | null;
  starsCount: number;
  forksCount: number;
  openIssuesCount: number;
  topics: string[];
  languages: Record<string, number>;
  indexStatus: RepositoryIndexStatus;
  indexedBranch: string | null;
  indexedCommitSha: string | null;
  indexedChunksCount: number;
  lastIndexedAt: string | null;
  indexError: string | null;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RepoTreeEntry {
  path: string;
  name: string;
  type: 'blob' | 'tree';
  sha: string;
  size: number | null;
}

export interface RepoTreeResponse {
  repositoryId: string;
  branch: string;
  commitSha: string;
  truncated: boolean;
  fromCache: boolean;
  fetchedAt: string;
  totalEntries: number;
  entries: RepoTreeEntry[];
}

export interface RepoContributor {
  login: string;
  avatarUrl: string;
  htmlUrl: string;
  contributions: number;
}

export interface RepoBranch {
  name: string;
  commitSha: string;
  protected: boolean;
}

export interface RepoDetailsResponse {
  repository: ConnectedRepository;
  languageStats: RepoLanguageStat[];
  branches: RepoBranch[];
  contributors: RepoContributor[];
  keyFiles: string[];
}

export interface RepoFileContent {
  path: string;
  name: string;
  sha: string;
  size: number;
  encoding: 'utf-8' | 'binary';
  content: string | null;
  isBinary: boolean;
  isTooLarge: boolean;
  htmlUrl: string;
}

export interface IndexingJobInfo {
  id: string;
  repositoryId: string;
  branch: string;
  status: IndexingJobStatus;
  totalFiles: number;
  processedFiles: number;
  totalChunks: number;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RepositoryIndexStatusResponse {
  repositoryId: string;
  indexStatus: RepositoryIndexStatus;
  indexedBranch: string | null;
  indexedCommitSha: string | null;
  indexedChunksCount: number;
  lastIndexedAt: string | null;
  indexError: string | null;
  latestJob: IndexingJobInfo | null;
}

export interface CodeCitation {
  filePath: string;
  startLine: number;
  endLine: number;
  language: string | null;
  symbolName: string | null;
  snippet: string;
  score: number;
}

export interface QaMessage {
  id: string;
  repositoryId: string;
  role: 'user' | 'assistant';
  content: string;
  citations: CodeCitation[];
  model: string | null;
  createdAt: string;
}

export type IssueDifficulty = 'beginner' | 'intermediate' | 'advanced';

export interface GitHubIssueLabel {
  name: string;
  color: string;
  description: string | null;
}

export interface GitHubIssueItem {
  number: number;
  title: string;
  body: string | null;
  state: 'open' | 'closed';
  htmlUrl: string;
  authorLogin: string;
  authorAvatarUrl: string | null;
  labels: GitHubIssueLabel[];
  commentsCount: number;
  assigneeCount: number;
  isAssigned: boolean;
  difficultyHint: IssueDifficulty;
  beginnerScore: number;
  hasAiAnalysis: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GitHubIssueComment {
  id: number;
  authorLogin: string;
  authorAvatarUrl: string | null;
  body: string;
  htmlUrl: string;
  createdAt: string;
}

export interface IssueBreakdown {
  id: string;
  repositoryId: string;
  issueNumber: number;
  difficulty: IssueDifficulty;
  difficultyReason: string;
  problemSummary: string;
  likelyArea: string;
  whatToInvestigate: string[];
  implementationPlan: string[];
  validationSteps: string[];
  citations: CodeCitation[];
  model: string | null;
  updatedAt: string;
}

export interface IssueDetailResponse {
  issue: GitHubIssueItem;
  comments: GitHubIssueComment[];
  analysis: IssueBreakdown | null;
}
