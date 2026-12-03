import type {
  ConnectedRepository,
  GitHubAvailableRepo,
  RepoDetailsResponse,
  RepoFileContent,
  RepoLanguageStat,
  RepoTreeEntry,
  RepoTreeResponse,
} from '@issuepilot/shared';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { AuthService } from '../auth/auth.service';
import { DbService } from '../db';
import {
  type ConnectedRepositoryRow,
  connectedRepositories,
  repositoryTrees,
} from '../db/schema';
import { GitHubClient, parseRepositoryReference } from '../github/github.client';

const uuidSchema = z.string().uuid();

const KEY_FILE_PRIORITY = [
  'readme.md',
  'contributing.md',
  'architecture.md',
  'code_of_conduct.md',
  'package.json',
  'pnpm-workspace.yaml',
  'turbo.json',
  'pyproject.toml',
  'requirements.txt',
  'go.mod',
  'cargo.toml',
  'dockerfile',
  'docker-compose.yml',
  'docker-compose.yaml',
  'makefile',
  'src/main.ts',
  'src/index.ts',
  'src/app.ts',
  'app/main.py',
  'main.go',
];

export function computeLanguageStats(languages: Record<string, number>): RepoLanguageStat[] {
  const entries = Object.entries(languages).filter(([, bytes]) => bytes > 0);
  const totalBytes = entries.reduce((sum, [, bytes]) => sum + bytes, 0);
  if (totalBytes === 0) {
    return [];
  }

  return entries
    .sort((a, b) => b[1] - a[1])
    .map(([language, bytes]) => ({
      language,
      bytes,
      percentage: Math.round((bytes / totalBytes) * 1000) / 10,
    }));
}

export function detectKeyFiles(entries: RepoTreeEntry[]): string[] {
  const blobs = entries.filter((entry) => entry.type === 'blob');
  const lowerToPath = new Map<string, string>();
  for (const blob of blobs) {
    lowerToPath.set(blob.path.toLowerCase(), blob.path);
  }

  const detected: string[] = [];
  for (const candidate of KEY_FILE_PRIORITY) {
    const match = lowerToPath.get(candidate);
    if (match) {
      detected.push(match);
    }
  }

  const workflow = blobs.find((entry) =>
    entry.path.toLowerCase().startsWith('.github/workflows/') &&
    (entry.path.endsWith('.yml') || entry.path.endsWith('.yaml')),
  );
  if (workflow && !detected.includes(workflow.path)) {
    detected.push(workflow.path);
  }

  return detected.slice(0, 12);
}

@Injectable()
export class RepositoriesService {
  constructor(
    private readonly dbService: DbService,
    private readonly authService: AuthService,
    private readonly githubClient: GitHubClient,
  ) {}

  async listAvailableGitHubRepos(
    userId: string,
    page = 1,
    perPage = 30,
    search = '',
  ): Promise<GitHubAvailableRepo[]> {
    const token = await this.authService.getDecryptedTokenForUser(userId);
    const repos = await this.githubClient.listUserRepositories(token, page, perPage);
    const query = search.trim().toLowerCase();
    if (!query) {
      return repos;
    }

    return repos.filter(
      (repo) =>
        repo.fullName.toLowerCase().includes(query) ||
        (repo.description?.toLowerCase().includes(query) ?? false) ||
        (repo.primaryLanguage?.toLowerCase().includes(query) ?? false),
    );
  }

  async listConnectedRepositories(userId: string): Promise<ConnectedRepository[]> {
    const rows = await this.dbService.db
      .select()
      .from(connectedRepositories)
      .where(eq(connectedRepositories.userId, userId))
      .orderBy(desc(connectedRepositories.updatedAt));

    return rows.map((row) => this.toConnectedRepository(row));
  }

  async connectRepository(userId: string, repoInput: string): Promise<ConnectedRepository> {
    const { owner, repo } = parseRepositoryReference(repoInput);
    const token = await this.authService.getDecryptedTokenForUser(userId);

    const [metadata, languages] = await Promise.all([
      this.githubClient.getRepository(token, owner, repo),
      this.githubClient.getRepositoryLanguages(token, owner, repo),
    ]);

    const now = new Date();
    const [saved] = await this.dbService.db
      .insert(connectedRepositories)
      .values({
        userId,
        githubRepoId: metadata.githubRepoId,
        owner: metadata.owner,
        name: metadata.name,
        fullName: metadata.fullName,
        description: metadata.description,
        defaultBranch: metadata.defaultBranch,
        isPrivate: metadata.isPrivate,
        htmlUrl: metadata.htmlUrl,
        primaryLanguage: metadata.primaryLanguage,
        starsCount: metadata.starsCount,
        forksCount: metadata.forksCount,
        openIssuesCount: metadata.openIssuesCount,
        topics: metadata.topics,
        languages,
        indexStatus: 'pending',
        lastSyncedAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [connectedRepositories.userId, connectedRepositories.fullName],
        set: {
          githubRepoId: metadata.githubRepoId,
          owner: metadata.owner,
          name: metadata.name,
          description: metadata.description,
          defaultBranch: metadata.defaultBranch,
          isPrivate: metadata.isPrivate,
          htmlUrl: metadata.htmlUrl,
          primaryLanguage: metadata.primaryLanguage,
          starsCount: metadata.starsCount,
          forksCount: metadata.forksCount,
          openIssuesCount: metadata.openIssuesCount,
          topics: metadata.topics,
          languages,
          lastSyncedAt: now,
          updatedAt: now,
        },
      })
      .returning();

    // Warm default branch tree cache on connect; non-fatal if repo is empty or oversized.
    try {
      await this.fetchAndCacheTree(token, saved, saved.defaultBranch);
    } catch {
      // Tree can still be fetched on demand inside the explorer.
    }

    return this.toConnectedRepository(saved);
  }

  async getRepositoryDetails(userId: string, repositoryId: string): Promise<RepoDetailsResponse> {
    const repoRow = await this.requireOwnedRepository(userId, repositoryId);
    const token = await this.authService.getDecryptedTokenForUser(userId);

    const [branches, contributors, tree] = await Promise.all([
      this.githubClient.getRepositoryBranches(token, repoRow.owner, repoRow.name),
      this.githubClient.getRepositoryContributors(token, repoRow.owner, repoRow.name),
      this.getRepositoryTree(userId, repositoryId, { branch: repoRow.defaultBranch }).catch(() => null),
    ]);

    return {
      repository: this.toConnectedRepository(repoRow),
      languageStats: computeLanguageStats(repoRow.languages),
      branches,
      contributors,
      keyFiles: tree ? detectKeyFiles(tree.entries) : [],
    };
  }

  async getRepositoryTree(
    userId: string,
    repositoryId: string,
    options: { branch?: string; refresh?: boolean; path?: string } = {},
  ): Promise<RepoTreeResponse> {
    const repoRow = await this.requireOwnedRepository(userId, repositoryId);
    const targetBranch = options.branch?.trim() || repoRow.defaultBranch;
    const token = await this.authService.getDecryptedTokenForUser(userId);

    if (options.path !== undefined) {
      const entries = await this.githubClient.getDirectoryEntries(
        token,
        repoRow.owner,
        repoRow.name,
        options.path,
        targetBranch,
      );
      return {
        repositoryId: repoRow.id,
        branch: targetBranch,
        commitSha: '',
        truncated: false,
        fromCache: false,
        fetchedAt: new Date().toISOString(),
        totalEntries: entries.length,
        entries,
      };
    }

    if (!options.refresh) {
      const [cached] = await this.dbService.db
        .select()
        .from(repositoryTrees)
        .where(
          and(
            eq(repositoryTrees.repositoryId, repoRow.id),
            eq(repositoryTrees.branch, targetBranch),
          ),
        )
        .limit(1);

      if (cached) {
        return {
          repositoryId: repoRow.id,
          branch: cached.branch,
          commitSha: cached.commitSha,
          truncated: cached.truncated,
          fromCache: true,
          fetchedAt: cached.fetchedAt.toISOString(),
          totalEntries: cached.entries.length,
          entries: cached.entries,
        };
      }
    }

    return this.fetchAndCacheTree(token, repoRow, targetBranch);
  }

  async getRepositoryFile(
    userId: string,
    repositoryId: string,
    filePath: string,
    ref?: string,
  ): Promise<RepoFileContent> {
    const repoRow = await this.requireOwnedRepository(userId, repositoryId);
    const token = await this.authService.getDecryptedTokenForUser(userId);
    const targetRef = ref?.trim() || repoRow.defaultBranch;

    return this.githubClient.getFileContent(token, repoRow.owner, repoRow.name, filePath, targetRef);
  }

  async syncRepository(
    userId: string,
    repositoryId: string,
    branch?: string,
  ): Promise<{ repository: ConnectedRepository; tree: RepoTreeResponse }> {
    const repoRow = await this.requireOwnedRepository(userId, repositoryId);
    const token = await this.authService.getDecryptedTokenForUser(userId);

    const [metadata, languages] = await Promise.all([
      this.githubClient.getRepository(token, repoRow.owner, repoRow.name),
      this.githubClient.getRepositoryLanguages(token, repoRow.owner, repoRow.name),
    ]);

    const now = new Date();
    const [updated] = await this.dbService.db
      .update(connectedRepositories)
      .set({
        description: metadata.description,
        defaultBranch: metadata.defaultBranch,
        isPrivate: metadata.isPrivate,
        primaryLanguage: metadata.primaryLanguage,
        starsCount: metadata.starsCount,
        forksCount: metadata.forksCount,
        openIssuesCount: metadata.openIssuesCount,
        topics: metadata.topics,
        languages,
        lastSyncedAt: now,
        updatedAt: now,
      })
      .where(
        and(eq(connectedRepositories.id, repoRow.id), eq(connectedRepositories.userId, userId)),
      )
      .returning();

    const targetBranch = branch?.trim() || updated.defaultBranch;
    const tree = await this.fetchAndCacheTree(token, updated, targetBranch);

    return {
      repository: this.toConnectedRepository(updated),
      tree,
    };
  }

  async disconnectRepository(userId: string, repositoryId: string): Promise<{ ok: true }> {
    const repoRow = await this.requireOwnedRepository(userId, repositoryId);
    await this.dbService.db
      .delete(connectedRepositories)
      .where(
        and(eq(connectedRepositories.id, repoRow.id), eq(connectedRepositories.userId, userId)),
      );
    return { ok: true };
  }

  private async fetchAndCacheTree(
    token: string,
    repoRow: ConnectedRepositoryRow,
    branch: string,
  ): Promise<RepoTreeResponse> {
    const treeResult = await this.githubClient.getGitTree(
      token,
      repoRow.owner,
      repoRow.name,
      branch,
    );

    const now = new Date();
    const [savedTree] = await this.dbService.db
      .insert(repositoryTrees)
      .values({
        repositoryId: repoRow.id,
        branch,
        commitSha: treeResult.commitSha,
        truncated: treeResult.truncated,
        entries: treeResult.entries,
        fetchedAt: now,
      })
      .onConflictDoUpdate({
        target: [repositoryTrees.repositoryId, repositoryTrees.branch],
        set: {
          commitSha: treeResult.commitSha,
          truncated: treeResult.truncated,
          entries: treeResult.entries,
          fetchedAt: now,
        },
      })
      .returning();

    return {
      repositoryId: repoRow.id,
      branch: savedTree.branch,
      commitSha: savedTree.commitSha,
      truncated: savedTree.truncated,
      fromCache: false,
      fetchedAt: savedTree.fetchedAt.toISOString(),
      totalEntries: savedTree.entries.length,
      entries: savedTree.entries,
    };
  }

  public async requireOwnedRepository(
    userId: string,
    repositoryId: string,
  ): Promise<ConnectedRepositoryRow> {
    const parsedId = uuidSchema.safeParse(repositoryId);
    if (!parsedId.success) {
      throw new BadRequestException('Invalid repository identifier.');
    }

    const [row] = await this.dbService.db
      .select()
      .from(connectedRepositories)
      .where(
        and(
          eq(connectedRepositories.id, parsedId.data),
          eq(connectedRepositories.userId, userId),
        ),
      )
      .limit(1);

    if (!row) {
      throw new NotFoundException('Connected repository not found.');
    }
    return row;
  }

  toConnectedRepository(row: ConnectedRepositoryRow): ConnectedRepository {
    return {
      id: row.id,
      userId: row.userId,
      githubRepoId: row.githubRepoId,
      owner: row.owner,
      name: row.name,
      fullName: row.fullName,
      description: row.description,
      defaultBranch: row.defaultBranch,
      isPrivate: row.isPrivate,
      htmlUrl: row.htmlUrl,
      primaryLanguage: row.primaryLanguage,
      starsCount: row.starsCount,
      forksCount: row.forksCount,
      openIssuesCount: row.openIssuesCount,
      topics: row.topics,
      languages: row.languages,
      indexStatus: row.indexStatus,
      indexedBranch: row.indexedBranch,
      indexedCommitSha: row.indexedCommitSha,
      indexedChunksCount: row.indexedChunksCount,
      lastIndexedAt: row.lastIndexedAt ? row.lastIndexedAt.toISOString() : null,
      indexError: row.indexError,
      lastSyncedAt: row.lastSyncedAt ? row.lastSyncedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
