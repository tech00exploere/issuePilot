import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from 'drizzle-orm/pg-core';
import type {
  AuthMethod,
  CodeCitation,
  IndexingJobStatus,
  IssueDifficulty,
  RepoTreeEntry,
  RepositoryIndexStatus,
} from '../types/models';

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  githubId: text('github_id').notNull().unique(),
  username: text('username').notNull(),
  displayName: text('display_name'),
  avatarUrl: text('avatar_url'),
  email: text('email'),
  authMethod: text('auth_method').$type<AuthMethod>().notNull(),
  encryptedAccessToken: text('encrypted_access_token').notNull(),
  tokenScopes: text('token_scopes').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const connectedRepositories = pgTable(
  'connected_repositories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    githubRepoId: bigint('github_repo_id', { mode: 'number' }).notNull(),
    owner: text('owner').notNull(),
    name: text('name').notNull(),
    fullName: text('full_name').notNull(),
    description: text('description'),
    defaultBranch: text('default_branch').notNull(),
    isPrivate: boolean('is_private').notNull().default(false),
    htmlUrl: text('html_url').notNull(),
    primaryLanguage: text('primary_language'),
    starsCount: integer('stars_count').notNull().default(0),
    forksCount: integer('forks_count').notNull().default(0),
    openIssuesCount: integer('open_issues_count').notNull().default(0),
    topics: jsonb('topics').$type<string[]>().notNull().default([]),
    languages: jsonb('languages').$type<Record<string, number>>().notNull().default({}),
    indexStatus: text('index_status')
      .$type<RepositoryIndexStatus>()
      .notNull()
      .default('pending'),
    indexedBranch: text('indexed_branch'),
    indexedCommitSha: text('indexed_commit_sha'),
    indexedChunksCount: integer('indexed_chunks_count').notNull().default(0),
    lastIndexedAt: timestamp('last_indexed_at', { withTimezone: true }),
    indexError: text('index_error'),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('connected_repositories_user_fullname_idx').on(table.userId, table.fullName),
  ],
);

export const repositoryTrees = pgTable(
  'repository_trees',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    repositoryId: uuid('repository_id')
      .notNull()
      .references(() => connectedRepositories.id, { onDelete: 'cascade' }),
    branch: text('branch').notNull(),
    commitSha: text('commit_sha').notNull(),
    truncated: boolean('truncated').notNull().default(false),
    entries: jsonb('entries').$type<RepoTreeEntry[]>().notNull().default([]),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('repository_trees_repo_branch_idx').on(table.repositoryId, table.branch),
  ],
);

export const codeChunks = pgTable(
  'code_chunks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    repositoryId: uuid('repository_id')
      .notNull()
      .references(() => connectedRepositories.id, { onDelete: 'cascade' }),
    branch: text('branch').notNull(),
    filePath: text('file_path').notNull(),
    language: text('language'),
    chunkIndex: integer('chunk_index').notNull(),
    startLine: integer('start_line').notNull(),
    endLine: integer('end_line').notNull(),
    symbolName: text('symbol_name'),
    content: text('content').notNull(),
    contentHash: text('content_hash').notNull(),
    embedding: vector('embedding', { dimensions: 768 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('code_chunks_repo_branch_idx').on(table.repositoryId, table.branch),
    index('code_chunks_embedding_idx').using('hnsw', table.embedding.op('vector_cosine_ops')),
  ],
);

export const indexingJobs = pgTable(
  'indexing_jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    repositoryId: uuid('repository_id')
      .notNull()
      .references(() => connectedRepositories.id, { onDelete: 'cascade' }),
    branch: text('branch').notNull(),
    status: text('status').$type<IndexingJobStatus>().notNull().default('queued'),
    totalFiles: integer('total_files').notNull().default(0),
    processedFiles: integer('processed_files').notNull().default(0),
    totalChunks: integer('total_chunks').notNull().default(0),
    errorMessage: text('error_message'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('indexing_jobs_repo_created_idx').on(table.repositoryId, table.createdAt)],
);

export const qaMessages = pgTable(
  'qa_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    repositoryId: uuid('repository_id')
      .notNull()
      .references(() => connectedRepositories.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').$type<'user' | 'assistant'>().notNull(),
    content: text('content').notNull(),
    citations: jsonb('citations').$type<CodeCitation[]>().notNull().default([]),
    model: text('model'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('qa_messages_repo_user_created_idx').on(
      table.repositoryId,
      table.userId,
      table.createdAt,
    ),
  ],
);

export const issueAnalyses = pgTable(
  'issue_analyses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    repositoryId: uuid('repository_id')
      .notNull()
      .references(() => connectedRepositories.id, { onDelete: 'cascade' }),
    issueNumber: integer('issue_number').notNull(),
    issueTitle: text('issue_title').notNull(),
    difficulty: text('difficulty').$type<IssueDifficulty>().notNull(),
    difficultyReason: text('difficulty_reason').notNull(),
    problemSummary: text('problem_summary').notNull(),
    likelyArea: text('likely_area').notNull(),
    whatToInvestigate: jsonb('what_to_investigate').$type<string[]>().notNull().default([]),
    implementationPlan: jsonb('implementation_plan').$type<string[]>().notNull().default([]),
    validationSteps: jsonb('validation_steps').$type<string[]>().notNull().default([]),
    citations: jsonb('citations').$type<CodeCitation[]>().notNull().default([]),
    model: text('model'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('issue_analyses_repo_issue_idx').on(table.repositoryId, table.issueNumber),
  ],
);

export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;
export type ConnectedRepositoryRow = typeof connectedRepositories.$inferSelect;
export type RepositoryTreeRow = typeof repositoryTrees.$inferSelect;
export type CodeChunkRow = typeof codeChunks.$inferSelect;
export type IndexingJobRow = typeof indexingJobs.$inferSelect;
export type QaMessageRow = typeof qaMessages.$inferSelect;
export type IssueAnalysisRow = typeof issueAnalyses.$inferSelect;

export const trackedContributions = pgTable(
  'tracked_contributions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    repositoryId: uuid('repository_id').references(() => connectedRepositories.id, {
      onDelete: 'set null',
    }),
    repoFullName: text('repo_full_name').notNull(),
    issueNumber: integer('issue_number').notNull(),
    issueTitle: text('issue_title').notNull(),
    issueUrl: text('issue_url').notNull(),
    status: text('status').notNull().default('working_on'),
    notes: text('notes'),
    prNumber: integer('pr_number'),
    prUrl: text('pr_url'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    userRepoIssueIdx: uniqueIndex('tracked_contributions_user_repo_issue_idx').on(
      table.userId,
      table.repoFullName,
      table.issueNumber,
    ),
    userIdx: index('tracked_contributions_user_idx').on(table.userId),
  }),
);

export type TrackedContributionRow = typeof trackedContributions.$inferSelect;

// StockPilot Tables
export const stocks = pgTable('stocks', {
  symbol: text('symbol').primaryKey(),
  companyName: text('company_name').notNull(),
  exchange: text('exchange').notNull().default('NSE'),
  sector: text('sector'),
  currentPrice: text('current_price').notNull(),
  changeAmount: text('change_amount').notNull().default('0.00'),
  changePercent: text('change_percent').notNull().default('0.00'),
  previousClose: text('previous_close'),
  dayHigh: text('day_high'),
  dayLow: text('day_low'),
  yearHigh52w: text('year_high_52w'),
  yearLow52w: text('year_low_52w'),
  marketCap: text('market_cap'),
  peRatio: text('pe_ratio'),
  pbRatio: text('pb_ratio'),
  roe: text('roe'),
  eps: text('eps'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const portfolios = pgTable('portfolios', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  virtualBalance: text('virtual_balance').notNull().default('100000.00'),
  totalInvested: text('total_invested').notNull().default('0.00'),
  realizedPnl: text('realized_pnl').notNull().default('0.00'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const holdings = pgTable('holdings', {
  id: uuid('id').defaultRandom().primaryKey(),
  portfolioId: uuid('portfolio_id')
    .notNull()
    .references(() => portfolios.id, { onDelete: 'cascade' }),
  stockSymbol: text('stock_symbol').notNull(),
  quantity: integer('quantity').notNull().default(0),
  averageBuyPrice: text('average_buy_price').notNull().default('0.00'),
  currentValue: text('current_value').notNull().default('0.00'),
  unrealizedPnl: text('unrealized_pnl').notNull().default('0.00'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const paperOrders = pgTable('paper_orders', {
  id: uuid('id').defaultRandom().primaryKey(),
  portfolioId: uuid('portfolio_id')
    .notNull()
    .references(() => portfolios.id, { onDelete: 'cascade' }),
  stockSymbol: text('stock_symbol').notNull(),
  orderType: text('order_type').$type<'BUY' | 'SELL'>().notNull(),
  quantity: integer('quantity').notNull(),
  executionPrice: text('execution_price').notNull(),
  totalAmount: text('total_amount').notNull(),
  status: text('status').$type<'EXECUTED' | 'CANCELLED'>().notNull().default('EXECUTED'),
  executedAt: timestamp('executed_at', { withTimezone: true }).defaultNow().notNull(),
});

export const watchlists = pgTable('watchlists', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  position: integer('position').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const watchlistItems = pgTable('watchlist_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  watchlistId: uuid('watchlist_id')
    .notNull()
    .references(() => watchlists.id, { onDelete: 'cascade' }),
  stockSymbol: text('stock_symbol').notNull(),
  position: integer('position').notNull().default(0),
  addedAt: timestamp('added_at', { withTimezone: true }).defaultNow().notNull(),
});

export const priceAlerts = pgTable('price_alerts', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  stockSymbol: text('stock_symbol').notNull(),
  alertType: text('alert_type').$type<'ABOVE' | 'BELOW' | 'PERCENT_CHANGE'>().notNull(),
  targetValue: text('target_value').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  triggeredAt: timestamp('triggered_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const journalEntries = pgTable('journal_entries', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  stockSymbol: text('stock_symbol'),
  title: text('title').notNull(),
  content: text('content').notNull(),
  tradeRationale: text('trade_rationale'),
  priceTarget: text('price_target'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export type StockRow = typeof stocks.$inferSelect;
export type PortfolioRow = typeof portfolios.$inferSelect;
export type HoldingRow = typeof holdings.$inferSelect;
export type PaperOrderRow = typeof paperOrders.$inferSelect;
export type WatchlistRow = typeof watchlists.$inferSelect;
export type WatchlistItemRow = typeof watchlistItems.$inferSelect;
export type PriceAlertRow = typeof priceAlerts.$inferSelect;
export type JournalEntryRow = typeof journalEntries.$inferSelect;

