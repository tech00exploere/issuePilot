import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { BadRequestError, NotFoundError } from '../common/errors';
import { getDb } from '../db';
import {
  type TrackedContributionRow,
  trackedContributions,
} from '../db/schema';
import { githubClient, parseRepositoryReference } from '../github/github.client';
import type {
  GitHubPullRequestPayload,
  GitHubPullRequestReviewPayload,
  GitHubSearchIssueItemPayload,
} from '../github/github.types';
import type {
  ContributionIssueItem,
  ContributionPrStatus,
  ContributionPullRequest,
  ContributionsDashboardResponse,
  ContributionSummary,
  RepoContributionStats,
  RepositoryPullRequestsResponse,
  TrackIssueRequest,
  TrackedContribution,
  TrackedContributionStatus,
} from '../types/models';
import { authService } from './auth.service';
import { repositoriesService } from './repositories.service';

const uuidSchema = z.string().uuid();

const trackIssueSchema = z.object({
  repositoryId: z.string().uuid().nullable().optional(),
  repoFullName: z
    .string()
    .trim()
    .min(3)
    .max(200)
    .refine((value) => {
      try {
        parseRepositoryReference(value);
        return true;
      } catch {
        return false;
      }
    }, 'Invalid repository full name (expected owner/repo).'),
  issueNumber: z.number().int().positive('Issue number must be positive.'),
  issueTitle: z.string().trim().min(1, 'Issue title is required.').max(500),
  issueUrl: z
    .string()
    .trim()
    .url('Issue URL must be a valid URL.')
    .max(500),
  status: z
    .enum(['working_on', 'pr_submitted', 'completed'])
    .optional()
    .default('working_on'),
  notes: z.string().trim().max(2000).nullable().optional(),
  prNumber: z.number().int().positive().nullable().optional(),
  prUrl: z.string().trim().url('PR URL must be a valid URL.').max(500).nullable().optional(),
});

export function parseRepoFullNameFromApiUrl(
  repositoryUrl: string,
  fallbackHtmlUrl?: string,
): string {
  const apiMarker = '/repos/';
  const markerIndex = repositoryUrl.indexOf(apiMarker);
  if (markerIndex !== -1) {
    const slug = repositoryUrl
      .slice(markerIndex + apiMarker.length)
      .replace(/^\/+|\/+$/g, '');
    const parts = slug.split('/');
    if (parts.length >= 2 && parts[0] && parts[1]) {
      return `${parts[0]}/${parts[1]}`;
    }
  }

  if (fallbackHtmlUrl) {
    try {
      const parsed = new URL(fallbackHtmlUrl);
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts.length >= 2) {
        return `${parts[0]}/${parts[1]}`;
      }
    } catch {
      // Ignore fallback URL parse errors.
    }
  }

  return repositoryUrl;
}

export function derivePullRequestReviewStatus(
  pr: Pick<GitHubPullRequestPayload, 'state' | 'draft' | 'merged_at' | 'pull_request' | 'requested_reviewers'>,
  reviews: GitHubPullRequestReviewPayload[],
): ContributionPrStatus {
  const merged = Boolean(pr.merged_at ?? pr.pull_request?.merged_at);
  if (merged) {
    return 'merged';
  }

  if (pr.state === 'closed') {
    return 'closed';
  }

  if (pr.draft) {
    return 'draft';
  }

  const orderedReviews = [...reviews].sort((a, b) => {
    const aTime = a.submitted_at ? Date.parse(a.submitted_at) : 0;
    const bTime = b.submitted_at ? Date.parse(b.submitted_at) : 0;
    return aTime - bTime;
  });

  const verdictByReviewer = new Map<string, string>();
  let hasCommentedReview = false;

  for (const review of orderedReviews) {
    const state = review.state.toUpperCase();
    if (state === 'PENDING') {
      continue;
    }

    const reviewer = review.user?.login?.toLowerCase() ?? `review-${review.id}`;
    if (state === 'COMMENTED') {
      hasCommentedReview = true;
      continue;
    }

    if (state === 'DISMISSED') {
      verdictByReviewer.delete(reviewer);
      continue;
    }

    if (state === 'APPROVED' || state === 'CHANGES_REQUESTED') {
      verdictByReviewer.set(reviewer, state);
    }
  }

  const verdicts = [...verdictByReviewer.values()];
  if (verdicts.includes('CHANGES_REQUESTED')) {
    return 'changes_requested';
  }
  if (verdicts.includes('APPROVED')) {
    return 'approved';
  }
  if ((pr.requested_reviewers?.length ?? 0) > 0) {
    return 'review_required';
  }
  if (hasCommentedReview) {
    return 'commented';
  }
  return 'open';
}

export function mapPullRequestItem(
  pr: GitHubPullRequestPayload,
  repoFullName: string,
  repositoryId: string | null,
  reviews: GitHubPullRequestReviewPayload[] = [],
): ContributionPullRequest {
  const merged = Boolean(pr.merged_at ?? pr.pull_request?.merged_at);
  return {
    id: pr.id,
    number: pr.number,
    title: pr.title,
    htmlUrl: pr.html_url,
    repoFullName,
    repositoryId,
    state: pr.state,
    draft: Boolean(pr.draft),
    merged,
    reviewStatus: derivePullRequestReviewStatus(pr, reviews),
    authorLogin: pr.user?.login ?? 'unknown',
    authorAvatarUrl: pr.user?.avatar_url ?? null,
    headRef: pr.head?.ref ?? null,
    baseRef: pr.base?.ref ?? null,
    commentsCount: (pr.comments ?? 0) + (pr.review_comments ?? 0),
    commitsCount: pr.commits ?? null,
    additions: pr.additions ?? null,
    deletions: pr.deletions ?? null,
    changedFiles: pr.changed_files ?? null,
    labels: (pr.labels ?? []).map((label, index) => ({
      id: label.id ?? index + 1,
      name: label.name,
      color: label.color ?? '6366f1',
      description: label.description ?? null,
    })),
    createdAt: pr.created_at,
    updatedAt: pr.updated_at,
    mergedAt: pr.merged_at ?? pr.pull_request?.merged_at ?? null,
  };
}

function mapPullRequestFromSearchItem(
  item: GitHubSearchIssueItemPayload,
  repoFullName: string,
  repositoryId: string | null,
): ContributionPullRequest {
  const mergedAt = item.pull_request?.merged_at ?? null;
  const merged = Boolean(mergedAt);
  const reviewStatus: ContributionPrStatus = merged
    ? 'merged'
    : item.state === 'closed'
      ? 'closed'
      : item.draft
        ? 'draft'
        : 'open';

  return {
    id: item.id,
    number: item.number,
    title: item.title,
    htmlUrl: item.pull_request?.html_url ?? item.html_url,
    repoFullName,
    repositoryId,
    state: item.state,
    draft: Boolean(item.draft),
    merged,
    reviewStatus,
    authorLogin: item.user?.login ?? 'unknown',
    authorAvatarUrl: item.user?.avatar_url ?? null,
    headRef: null,
    baseRef: null,
    commentsCount: item.comments,
    commitsCount: null,
    additions: null,
    deletions: null,
    changedFiles: null,
    labels: item.labels.map((label, index) => ({
      id: label.id ?? index + 1,
      name: label.name,
      color: label.color ?? '6366f1',
      description: label.description ?? null,
    })),
    createdAt: item.created_at,
    updatedAt: item.updated_at,
    mergedAt,
  };
}

async function mapInBatches<T, R>(
  items: T[],
  batchSize: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const chunk = items.slice(i, i + batchSize);
    const chunkResults = await Promise.all(chunk.map(fn));
    results.push(...chunkResults);
  }
  return results;
}

export class ContributionsService {
  async getDashboard(
    userId: string,
    options?: { repoId?: string },
  ): Promise<ContributionsDashboardResponse> {
    const db = getDb();
    const user = await authService.getUserById(userId);
    const token = await authService.getDecryptedTokenForUser(userId);

    const connectedRepos = await repositoriesService.listConnectedRepositories(userId);
    const repoIdByFullName = new Map<string, string>();
    for (const repo of connectedRepos) {
      repoIdByFullName.set(repo.fullName.toLowerCase(), repo.id);
    }

    let repoFilter: string | null = null;
    if (options?.repoId) {
      const owned = await repositoriesService.requireOwnedRepository(userId, options.repoId);
      repoFilter = owned.fullName;
    }

    const trackedRows = await db
      .select()
      .from(trackedContributions)
      .where(
        repoFilter
          ? and(
              eq(trackedContributions.userId, userId),
              eq(trackedContributions.repoFullName, repoFilter),
            )
          : eq(trackedContributions.userId, userId),
      )
      .orderBy(desc(trackedContributions.updatedAt));

    const warnings: string[] = [];
    const repoQualifier = repoFilter ? ` repo:${repoFilter}` : '';

    let prSearchItems: GitHubSearchIssueItemPayload[] = [];
    let assignedIssueItems: GitHubSearchIssueItemPayload[] = [];

    const [prSearchResult, assignedSearchResult] = await Promise.allSettled([
      githubClient.searchIssuesAndPullRequests(
        token,
        `author:${user.username} type:pr${repoQualifier}`,
        30,
      ),
      githubClient.searchIssuesAndPullRequests(
        token,
        `assignee:${user.username} type:issue is:open${repoQualifier}`,
        40,
      ),
    ]);

    if (prSearchResult.status === 'fulfilled') {
      prSearchItems = prSearchResult.value.items;
    } else {
      warnings.push(
        `Could not load your GitHub pull requests: ${
          prSearchResult.reason instanceof Error
            ? prSearchResult.reason.message
            : 'GitHub search unavailable'
        }`,
      );
    }

    if (assignedSearchResult.status === 'fulfilled') {
      assignedIssueItems = assignedSearchResult.value.items.filter(
        (item) => !item.pull_request,
      );
    } else {
      warnings.push(
        `Could not load your assigned GitHub issues: ${
          assignedSearchResult.reason instanceof Error
            ? assignedSearchResult.reason.message
            : 'GitHub search unavailable'
        }`,
      );
    }

    // Hydrate PRs with full PR details & reviews (capped to avoid exceeding rate limits)
    let partialReviewHydrationFailure = false;
    const prsToHydrate = prSearchItems.slice(0, 20);
    const hydratedPullRequests = await mapInBatches(
      prsToHydrate,
      5,
      async (item): Promise<ContributionPullRequest> => {
        const repoFullName = parseRepoFullNameFromApiUrl(
          item.repository_url,
          item.html_url,
        );
        const repositoryId =
          repoIdByFullName.get(repoFullName.toLowerCase()) ?? null;

        try {
          const { owner, repo } = parseRepositoryReference(repoFullName);
          const [prDetail, reviews] = await Promise.all([
            githubClient.getPullRequest(token, owner, repo, item.number),
            item.state === 'open'
              ? githubClient.listPullRequestReviews(token, owner, repo, item.number)
              : Promise.resolve([]),
          ]);
          return mapPullRequestItem(prDetail, repoFullName, repositoryId, reviews);
        } catch {
          partialReviewHydrationFailure = true;
          return mapPullRequestFromSearchItem(item, repoFullName, repositoryId);
        }
      },
    );

    const remainingPrs = prSearchItems.slice(20).map((item) => {
      const repoFullName = parseRepoFullNameFromApiUrl(
        item.repository_url,
        item.html_url,
      );
      const repositoryId = repoIdByFullName.get(repoFullName.toLowerCase()) ?? null;
      return mapPullRequestFromSearchItem(item, repoFullName, repositoryId);
    });

    if (partialReviewHydrationFailure) {
      warnings.push(
        'Some pull request review details could not be refreshed from GitHub; showing summary status.',
      );
    }

    const pullRequests = [...hydratedPullRequests, ...remainingPrs].sort(
      (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
    );

    // Merge tracked DB issues + GitHub assigned issues
    const issuesByKey = new Map<string, ContributionIssueItem>();

    for (const row of trackedRows) {
      const key = `${row.repoFullName.toLowerCase()}#${row.issueNumber}`;
      const repositoryId =
        row.repositoryId ??
        repoIdByFullName.get(row.repoFullName.toLowerCase()) ??
        null;

      issuesByKey.set(key, {
        id: key,
        repoFullName: row.repoFullName,
        repositoryId,
        issueNumber: row.issueNumber,
        title: row.issueTitle,
        htmlUrl: row.issueUrl,
        state: row.status === 'completed' ? 'closed' : 'open',
        source: 'tracked',
        trackingId: row.id,
        trackingStatus: this.normalizeTrackedStatus(row.status),
        notes: row.notes ?? null,
        linkedPrNumber: row.prNumber ?? null,
        linkedPrUrl: row.prUrl ?? null,
        labels: [],
        commentsCount: 0,
        updatedAt: row.updatedAt.toISOString(),
      });
    }

    for (const item of assignedIssueItems) {
      const repoFullName = parseRepoFullNameFromApiUrl(
        item.repository_url,
        item.html_url,
      );
      const key = `${repoFullName.toLowerCase()}#${item.number}`;
      const repositoryId =
        repoIdByFullName.get(repoFullName.toLowerCase()) ?? null;
      const existing = issuesByKey.get(key);

      const labels = item.labels.map((label, index) => ({
        id: label.id ?? index + 1,
        name: label.name,
        color: label.color ?? '6366f1',
        description: label.description ?? null,
      }));

      if (existing) {
        existing.source = 'both';
        existing.title = item.title;
        existing.htmlUrl = item.html_url;
        existing.state = item.state;
        existing.labels = labels;
        existing.commentsCount = item.comments;
        if (Date.parse(item.updated_at) > Date.parse(existing.updatedAt)) {
          existing.updatedAt = item.updated_at;
        }
      } else {
        issuesByKey.set(key, {
          id: key,
          repoFullName,
          repositoryId,
          issueNumber: item.number,
          title: item.title,
          htmlUrl: item.html_url,
          state: item.state,
          source: 'assigned',
          trackingId: null,
          trackingStatus: 'working_on',
          notes: null,
          linkedPrNumber: null,
          linkedPrUrl: null,
          labels,
          commentsCount: item.comments,
          updatedAt: item.updated_at,
        });
      }
    }

    const issues = [...issuesByKey.values()].sort(
      (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
    );

    const repositories = this.aggregateRepositoryStats(
      issues,
      pullRequests,
      repoIdByFullName,
    );

    const summary: ContributionSummary = {
      activeIssues: issues.filter(
        (issue) => issue.state === 'open' && issue.trackingStatus !== 'completed',
      ).length,
      openPrs: pullRequests.filter((pr) => pr.state === 'open').length,
      reviewRequiredPrs: pullRequests.filter(
        (pr) => pr.reviewStatus === 'review_required',
      ).length,
      changesRequestedPrs: pullRequests.filter(
        (pr) => pr.reviewStatus === 'changes_requested',
      ).length,
      approvedPrs: pullRequests.filter(
        (pr) => pr.reviewStatus === 'approved',
      ).length,
      mergedPrs: pullRequests.filter((pr) => pr.merged).length,
      closedPrs: pullRequests.filter((pr) => pr.state === 'closed' && !pr.merged)
        .length,
      repositoriesContributed: repositories.length,
    };

    return {
      summary,
      issues,
      pullRequests,
      repositories,
      fetchedAt: new Date().toISOString(),
      warnings,
    };
  }

  async listRepositoryPullRequests(
    userId: string,
    repositoryId: string,
    state: 'open' | 'closed' | 'all' = 'all',
  ): Promise<RepositoryPullRequestsResponse> {
    const repo = await repositoriesService.requireOwnedRepository(
      userId,
      repositoryId,
    );
    const token = await authService.getDecryptedTokenForUser(userId);

    const rawPrs = await githubClient.listRepositoryPullRequests(
      token,
      repo.owner,
      repo.name,
      { state, perPage: 25 },
    );

    let openHydratedCount = 0;
    const mapped = await mapInBatches(rawPrs, 5, async (pr) => {
      let reviews: GitHubPullRequestReviewPayload[] = [];
      if (pr.state === 'open' && !pr.draft && openHydratedCount < 15) {
        openHydratedCount += 1;
        try {
          reviews = await githubClient.listPullRequestReviews(
            token,
            repo.owner,
            repo.name,
            pr.number,
          );
        } catch {
          reviews = [];
        }
      }
      return mapPullRequestItem(pr, repo.fullName, repo.id, reviews);
    });

    return {
      repositoryId: repo.id,
      repoFullName: repo.fullName,
      pullRequests: mapped,
      fetchedAt: new Date().toISOString(),
    };
  }

  async trackIssue(
    userId: string,
    input: TrackIssueRequest,
  ): Promise<TrackedContribution> {
    const parsed = trackIssueSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequestError(
        parsed.error.issues[0]?.message || 'Invalid contribution tracking payload.',
      );
    }

    const payload = parsed.data;
    const parsedRepoRef = parseRepositoryReference(payload.repoFullName);
    const canonicalRepo = `${parsedRepoRef.owner}/${parsedRepoRef.repo}`;

    let resolvedRepositoryId: string | null = null;
    if (payload.repositoryId) {
      const ownedRepo = await repositoriesService.requireOwnedRepository(
        userId,
        payload.repositoryId,
      );
      resolvedRepositoryId = ownedRepo.id;
    } else {
      const connected = await repositoriesService.listConnectedRepositories(userId);
      const match = connected.find(
        (repo) => repo.fullName.toLowerCase() === canonicalRepo.toLowerCase(),
      );
      resolvedRepositoryId = match?.id ?? null;
    }

    const db = getDb();
    const now = new Date();
    const [row] = await db
      .insert(trackedContributions)
      .values({
        userId,
        repositoryId: resolvedRepositoryId,
        repoFullName: canonicalRepo,
        issueNumber: payload.issueNumber,
        issueTitle: payload.issueTitle,
        issueUrl: payload.issueUrl,
        status: payload.status,
        notes: payload.notes ?? null,
        prNumber: payload.prNumber ?? null,
        prUrl: payload.prUrl ?? null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [
          trackedContributions.userId,
          trackedContributions.repoFullName,
          trackedContributions.issueNumber,
        ],
        set: {
          repositoryId: resolvedRepositoryId,
          issueTitle: payload.issueTitle,
          issueUrl: payload.issueUrl,
          status: payload.status,
          notes: payload.notes ?? null,
          prNumber: payload.prNumber ?? null,
          prUrl: payload.prUrl ?? null,
          updatedAt: now,
        },
      })
      .returning();

    return this.toTrackedContribution(row);
  }

  async removeTrackedContribution(
    userId: string,
    contributionId: string,
  ): Promise<void> {
    if (!uuidSchema.safeParse(contributionId).success) {
      throw new BadRequestError('Invalid tracked contribution id.');
    }

    const db = getDb();
    const deleted = await db
      .delete(trackedContributions)
      .where(
        and(
          eq(trackedContributions.id, contributionId),
          eq(trackedContributions.userId, userId),
        ),
      )
      .returning({ id: trackedContributions.id });

    if (deleted.length === 0) {
      throw new NotFoundError('Tracked contribution not found.');
    }
  }

  aggregateRepositoryStats(
    issues: ContributionIssueItem[],
    pullRequests: ContributionPullRequest[],
    repoIdByFullName: Map<string, string>,
  ): RepoContributionStats[] {
    const byRepo = new Map<string, RepoContributionStats>();

    const getOrCreate = (repoFullName: string, repositoryId: string | null, timestamp: string) => {
      const key = repoFullName.toLowerCase();
      let entry = byRepo.get(key);
      if (!entry) {
        entry = {
          repoFullName,
          repositoryId: repositoryId ?? repoIdByFullName.get(key) ?? null,
          assignedIssuesCount: 0,
          trackedIssuesCount: 0,
          openPrsCount: 0,
          mergedPrsCount: 0,
          changesRequestedCount: 0,
          approvedCount: 0,
          lastActivityAt: timestamp,
        };
        byRepo.set(key, entry);
      } else if (Date.parse(timestamp) > Date.parse(entry.lastActivityAt)) {
        entry.lastActivityAt = timestamp;
      }
      return entry;
    };

    for (const issue of issues) {
      const entry = getOrCreate(
        issue.repoFullName,
        issue.repositoryId,
        issue.updatedAt,
      );
      if (issue.source === 'assigned' || issue.source === 'both') {
        entry.assignedIssuesCount += 1;
      }
      if (issue.source === 'tracked' || issue.source === 'both') {
        entry.trackedIssuesCount += 1;
      }
    }

    for (const pr of pullRequests) {
      const entry = getOrCreate(pr.repoFullName, pr.repositoryId, pr.updatedAt);
      if (pr.state === 'open') {
        entry.openPrsCount += 1;
      }
      if (pr.merged) {
        entry.mergedPrsCount += 1;
      }
      if (pr.reviewStatus === 'changes_requested') {
        entry.changesRequestedCount += 1;
      }
      if (pr.reviewStatus === 'approved') {
        entry.approvedCount += 1;
      }
    }

    return [...byRepo.values()].sort(
      (a, b) => Date.parse(b.lastActivityAt) - Date.parse(a.lastActivityAt),
    );
  }

  private normalizeTrackedStatus(status: string): TrackedContributionStatus {
    if (status === 'pr_submitted' || status === 'completed') {
      return status;
    }
    return 'working_on';
  }

  private toTrackedContribution(row: TrackedContributionRow): TrackedContribution {
    return {
      id: row.id,
      repositoryId: row.repositoryId,
      repoFullName: row.repoFullName,
      issueNumber: row.issueNumber,
      issueTitle: row.issueTitle,
      issueUrl: row.issueUrl,
      status: this.normalizeTrackedStatus(row.status),
      notes: row.notes ?? null,
      prNumber: row.prNumber ?? null,
      prUrl: row.prUrl ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}

export const contributionsService = new ContributionsService();
