import { and, desc, eq } from 'drizzle-orm';
import { callAiService } from '../common/ai-client';
import { BadRequestError } from '../common/errors';
import { getDb } from '../db';
import {
  type IssueAnalysisRow,
  issueAnalyses,
  repositoryTrees,
} from '../db/schema';
import { githubClient } from '../github/github.client';
import type { GitHubIssuePayload } from '../github/github.types';
import type {
  CodeCitation,
  GitHubIssueItem,
  IssueBreakdown,
  IssueDetailResponse,
  IssueDifficulty,
} from '../types/models';
import { authService } from './auth.service';
import { repositoriesService } from './repositories.service';

const BEGINNER_LABELS = new Set([
  'good first issue',
  'good-first-issue',
  'beginner',
  'beginner friendly',
  'beginner-friendly',
  'easy',
  'starter',
  'first-timers-only',
  'first timers only',
  'help wanted',
  'documentation',
  'docs',
]);

const ADVANCED_LABELS = new Set([
  'breaking',
  'breaking change',
  'breaking-change',
  'architecture',
  'rfc',
  'epic',
  'security',
  'performance',
  'refactor',
]);

interface AiAnalyzeIssuePayload {
  difficulty: IssueDifficulty;
  difficultyReason: string;
  problemSummary: string;
  likelyArea: string;
  whatToInvestigate: string[];
  implementationPlan: string[];
  validationSteps: string[];
  citations: CodeCitation[];
  model: string;
}

export function classifyIssueHeuristic(issue: GitHubIssuePayload): {
  difficultyHint: IssueDifficulty;
  beginnerScore: number;
} {
  let score = 48;
  const labelNames = issue.labels.map((l) => l.name.toLowerCase().trim());

  const hasBeginnerLabel = labelNames.some(
    (name) =>
      BEGINNER_LABELS.has(name) ||
      name.includes('good first') ||
      name.includes('beginner') ||
      name.includes('starter'),
  );
  const hasAdvancedLabel = labelNames.some(
    (name) =>
      ADVANCED_LABELS.has(name) ||
      name.includes('breaking') ||
      name.includes('architecture'),
  );

  if (hasBeginnerLabel) score += 35;
  if (hasAdvancedLabel) score -= 28;

  const assigneeCount = issue.assignees?.length ?? 0;
  if (assigneeCount === 0) {
    score += 12;
  } else {
    score -= 18;
  }

  if (issue.comments <= 5) {
    score += 8;
  } else if (issue.comments > 20) {
    score -= 14;
  }

  const bodyLen = (issue.body ?? '').trim().length;
  if (bodyLen >= 80) {
    score += 7;
  } else if (bodyLen < 20) {
    score -= 8;
  }

  const clamped = Math.max(0, Math.min(100, score));
  let difficultyHint: IssueDifficulty = 'intermediate';
  if ((hasBeginnerLabel && !hasAdvancedLabel) || clamped >= 68) {
    difficultyHint = 'beginner';
  } else if (clamped < 40 || hasAdvancedLabel) {
    difficultyHint = 'advanced';
  }

  return { difficultyHint, beginnerScore: clamped };
}

export class IssuesService {
  async listIssues(
    userId: string,
    repositoryId: string,
    options: {
      state?: 'open' | 'closed' | 'all';
      filter?: 'all' | 'beginner' | 'unassigned';
      sort?: 'recommended' | 'updated';
      search?: string;
    } = {},
  ): Promise<GitHubIssueItem[]> {
    const repoRow = await repositoriesService.requireOwnedRepository(userId, repositoryId);
    const token = await authService.getDecryptedTokenForUser(userId);

    const [rawIssues, cachedAnalyses] = await Promise.all([
      githubClient.listRepositoryIssues(token, repoRow.owner, repoRow.name, {
        state: options.state ?? 'open',
        perPage: 50,
      }),
      getDb()
        .select({
          issueNumber: issueAnalyses.issueNumber,
          difficulty: issueAnalyses.difficulty,
        })
        .from(issueAnalyses)
        .where(eq(issueAnalyses.repositoryId, repoRow.id)),
    ]);

    const analysisByNumber = new Map<number, IssueDifficulty>();
    for (const row of cachedAnalyses) {
      analysisByNumber.set(row.issueNumber, row.difficulty);
    }

    let items = rawIssues.map((raw) =>
      this.mapIssueItem(raw, analysisByNumber.get(raw.number)),
    );

    const filter = options.filter ?? 'all';
    if (filter === 'beginner') {
      items = items.filter((item) => item.difficultyHint === 'beginner');
    } else if (filter === 'unassigned') {
      items = items.filter((item) => !item.isAssigned);
    }

    const q = (options.search ?? '').trim().toLowerCase();
    if (q) {
      items = items.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          String(item.number).includes(q) ||
          item.labels.some((label) => label.name.toLowerCase().includes(q)),
      );
    }

    if (options.sort === 'recommended') {
      items.sort((a, b) => b.beginnerScore - a.beginnerScore);
    }

    return items;
  }

  async getIssueDetail(
    userId: string,
    repositoryId: string,
    issueNumber: number,
  ): Promise<IssueDetailResponse> {
    this.assertValidIssueNumber(issueNumber);
    const repoRow = await repositoriesService.requireOwnedRepository(userId, repositoryId);
    const token = await authService.getDecryptedTokenForUser(userId);

    const [rawIssue, comments, cachedRows] = await Promise.all([
      githubClient.getRepositoryIssue(token, repoRow.owner, repoRow.name, issueNumber),
      githubClient.listIssueComments(token, repoRow.owner, repoRow.name, issueNumber),
      getDb()
        .select()
        .from(issueAnalyses)
        .where(
          and(
            eq(issueAnalyses.repositoryId, repoRow.id),
            eq(issueAnalyses.issueNumber, issueNumber),
          ),
        )
        .limit(1),
    ]);

    const cached = cachedRows[0] ?? null;
    const issue = this.mapIssueItem(rawIssue, cached?.difficulty);

    return {
      issue,
      comments,
      analysis: cached ? this.toIssueBreakdown(cached) : null,
    };
  }

  async analyzeIssue(
    userId: string,
    repositoryId: string,
    issueNumber: number,
    refresh = false,
  ): Promise<IssueBreakdown> {
    this.assertValidIssueNumber(issueNumber);
    const repoRow = await repositoriesService.requireOwnedRepository(userId, repositoryId);

    if (!refresh) {
      const [cached] = await getDb()
        .select()
        .from(issueAnalyses)
        .where(
          and(
            eq(issueAnalyses.repositoryId, repoRow.id),
            eq(issueAnalyses.issueNumber, issueNumber),
          ),
        )
        .limit(1);

      if (cached) {
        return this.toIssueBreakdown(cached);
      }
    }

    const token = await authService.getDecryptedTokenForUser(userId);
    const rawIssue = await githubClient.getRepositoryIssue(
      token,
      repoRow.owner,
      repoRow.name,
      issueNumber,
    );

    const targetBranch = repoRow.indexedBranch || repoRow.defaultBranch;
    const [cachedTree] = await getDb()
      .select({ entries: repositoryTrees.entries })
      .from(repositoryTrees)
      .where(
        and(
          eq(repositoryTrees.repositoryId, repoRow.id),
          eq(repositoryTrees.branch, targetBranch),
        ),
      )
      .orderBy(desc(repositoryTrees.fetchedAt))
      .limit(1);

    const treePaths = (cachedTree?.entries ?? [])
      .filter((entry) => entry.type === 'blob')
      .map((entry) => entry.path)
      .slice(0, 100);

    const isIndexed =
      repoRow.indexStatus === 'ready' && repoRow.indexedChunksCount > 0;

    const aiResult = await callAiService<AiAnalyzeIssuePayload>('/api/v1/issues/analyze', {
      repository_id: repoRow.id,
      repo_full_name: repoRow.fullName,
      branch: targetBranch,
      issue_number: issueNumber,
      title: rawIssue.title,
      body: rawIssue.body ?? '',
      labels: rawIssue.labels.map((l) => l.name),
      is_indexed: isIndexed,
      tree_paths: treePaths,
      top_k: 8,
    });

    const now = new Date();
    const [saved] = await getDb()
      .insert(issueAnalyses)
      .values({
        repositoryId: repoRow.id,
        issueNumber,
        issueTitle: rawIssue.title,
        difficulty: aiResult.difficulty,
        difficultyReason: aiResult.difficultyReason,
        problemSummary: aiResult.problemSummary,
        likelyArea: aiResult.likelyArea,
        whatToInvestigate: aiResult.whatToInvestigate,
        implementationPlan: aiResult.implementationPlan,
        validationSteps: aiResult.validationSteps,
        citations: aiResult.citations ?? [],
        model: aiResult.model ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [issueAnalyses.repositoryId, issueAnalyses.issueNumber],
        set: {
          issueTitle: rawIssue.title,
          difficulty: aiResult.difficulty,
          difficultyReason: aiResult.difficultyReason,
          problemSummary: aiResult.problemSummary,
          likelyArea: aiResult.likelyArea,
          whatToInvestigate: aiResult.whatToInvestigate,
          implementationPlan: aiResult.implementationPlan,
          validationSteps: aiResult.validationSteps,
          citations: aiResult.citations ?? [],
          model: aiResult.model ?? null,
          updatedAt: now,
        },
      })
      .returning();

    return this.toIssueBreakdown(saved);
  }

  private assertValidIssueNumber(issueNumber: number): void {
    if (!Number.isInteger(issueNumber) || issueNumber <= 0) {
      throw new BadRequestError('Invalid GitHub issue number.');
    }
  }

  mapIssueItem(
    raw: GitHubIssuePayload,
    cachedDifficulty?: IssueDifficulty,
  ): GitHubIssueItem {
    const heuristic = classifyIssueHeuristic(raw);
    const assigneeCount = raw.assignees?.length ?? 0;

    return {
      number: raw.number,
      title: raw.title,
      body: raw.body,
      state: raw.state,
      htmlUrl: raw.html_url,
      authorLogin: raw.user?.login ?? 'ghost',
      authorAvatarUrl: raw.user?.avatar_url ?? null,
      labels: raw.labels.map((label) => ({
        name: label.name,
        color: label.color,
        description: label.description ?? null,
      })),
      commentsCount: raw.comments,
      assigneeCount,
      isAssigned: assigneeCount > 0,
      difficultyHint: cachedDifficulty ?? heuristic.difficultyHint,
      beginnerScore: heuristic.beginnerScore,
      hasAiAnalysis: cachedDifficulty !== undefined,
      createdAt: raw.created_at,
      updatedAt: raw.updated_at,
    };
  }

  toIssueBreakdown(row: IssueAnalysisRow): IssueBreakdown {
    return {
      id: row.id,
      repositoryId: row.repositoryId,
      issueNumber: row.issueNumber,
      difficulty: row.difficulty,
      difficultyReason: row.difficultyReason,
      problemSummary: row.problemSummary,
      likelyArea: row.likelyArea,
      whatToInvestigate: row.whatToInvestigate ?? [],
      implementationPlan: row.implementationPlan ?? [],
      validationSteps: row.validationSteps ?? [],
      citations: row.citations ?? [],
      model: row.model,
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}

export const issuesService = new IssuesService();
