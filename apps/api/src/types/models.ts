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

export type ContributionPrStatus =
  | 'open'
  | 'draft'
  | 'review_required'
  | 'commented'
  | 'changes_requested'
  | 'approved'
  | 'merged'
  | 'closed';

export type TrackedContributionStatus =
  | 'working_on'
  | 'pr_submitted'
  | 'completed';

export interface TrackedContribution {
  id: string;
  repositoryId: string | null;
  repoFullName: string;
  issueNumber: number;
  issueTitle: string;
  issueUrl: string;
  status: TrackedContributionStatus;
  notes: string | null;
  prNumber: number | null;
  prUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TrackIssueRequest {
  repositoryId?: string | null;
  repoFullName: string;
  issueNumber: number;
  issueTitle: string;
  issueUrl: string;
  status?: TrackedContributionStatus;
  notes?: string | null;
  prNumber?: number | null;
  prUrl?: string | null;
}

export interface ContributionPullRequest {
  id: number;
  number: number;
  title: string;
  htmlUrl: string;
  repoFullName: string;
  repositoryId: string | null;
  state: 'open' | 'closed';
  draft: boolean;
  merged: boolean;
  reviewStatus: ContributionPrStatus;
  authorLogin: string;
  authorAvatarUrl: string | null;
  headRef: string | null;
  baseRef: string | null;
  commentsCount: number;
  commitsCount: number | null;
  additions: number | null;
  deletions: number | null;
  changedFiles: number | null;
  labels: GitHubIssueLabel[];
  createdAt: string;
  updatedAt: string;
  mergedAt: string | null;
}

export interface ContributionIssueItem {
  id: string;
  repoFullName: string;
  repositoryId: string | null;
  issueNumber: number;
  title: string;
  htmlUrl: string;
  state: 'open' | 'closed';
  source: 'assigned' | 'tracked' | 'both';
  trackingId: string | null;
  trackingStatus: TrackedContributionStatus | null;
  notes: string | null;
  linkedPrNumber: number | null;
  linkedPrUrl: string | null;
  labels: GitHubIssueLabel[];
  commentsCount: number;
  updatedAt: string;
}

export interface RepoContributionStats {
  repoFullName: string;
  repositoryId: string | null;
  assignedIssuesCount: number;
  trackedIssuesCount: number;
  openPrsCount: number;
  mergedPrsCount: number;
  changesRequestedCount: number;
  approvedCount: number;
  lastActivityAt: string;
}

export interface ContributionSummary {
  activeIssues: number;
  openPrs: number;
  reviewRequiredPrs: number;
  changesRequestedPrs: number;
  approvedPrs: number;
  mergedPrs: number;
  closedPrs: number;
  repositoriesContributed: number;
}

export interface ContributionsDashboardResponse {
  summary: ContributionSummary;
  issues: ContributionIssueItem[];
  pullRequests: ContributionPullRequest[];
  repositories: RepoContributionStats[];
  fetchedAt: string;
  warnings: string[];
}

export interface RepositoryPullRequestsResponse {
  repositoryId: string;
  repoFullName: string;
  pullRequests: ContributionPullRequest[];
  fetchedAt: string;
}

// StockPilot Models
export interface StockSummary {
  symbol: string;
  companyName: string;
  exchange: string;
  sector: string | null;
  currentPrice: number;
  changeAmount: number;
  changePercent: number;
  previousClose: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  yearHigh52w: number | null;
  yearLow52w: number | null;
  marketCap: number | null;
  peRatio: number | null;
  pbRatio: number | null;
  roe: number | null;
  eps: number | null;
  updatedAt: string;
}

export interface CandleDataPoint {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketIndexInfo {
  name: string;
  value: number;
  changeAmount: number;
  changePercent: number;
}

export interface MarketOverviewResponse {
  marketStatus: 'OPEN' | 'CLOSED' | 'PRE_OPEN';
  nifty50: MarketIndexInfo;
  sensex: MarketIndexInfo;
  topGainers: StockSummary[];
  topLosers: StockSummary[];
  trendingStocks: StockSummary[];
  fetchedAt: string;
}

export interface PortfolioSummary {
  id: string;
  userId: string;
  virtualBalance: number;
  totalInvested: number;
  currentPortfolioValue: number;
  totalPnl: number;
  totalPnlPercent: number;
  realizedPnl: number;
  unrealizedPnl: number;
  updatedAt: string;
}

export interface HoldingSummary {
  id: string;
  stockSymbol: string;
  companyName: string;
  quantity: number;
  averageBuyPrice: number;
  currentPrice: number;
  investedAmount: number;
  currentValue: number;
  unrealizedPnl: number;
  unrealizedPnlPercent: number;
}

export interface PaperOrderSummary {
  id: string;
  stockSymbol: string;
  orderType: 'BUY' | 'SELL';
  quantity: number;
  executionPrice: number;
  totalAmount: number;
  status: 'EXECUTED' | 'CANCELLED';
  executedAt: string;
}

export interface WatchlistSummary {
  id: string;
  name: string;
  position: number;
  items: StockSummary[];
}

export interface PriceAlertSummary {
  id: string;
  stockSymbol: string;
  alertType: 'ABOVE' | 'BELOW' | 'PERCENT_CHANGE';
  targetValue: number;
  isActive: boolean;
  triggeredAt: string | null;
  createdAt: string;
}

export interface JournalEntrySummary {
  id: string;
  stockSymbol: string | null;
  title: string;
  content: string;
  tradeRationale: string | null;
  priceTarget: number | null;
  createdAt: string;
  updatedAt: string;
}

