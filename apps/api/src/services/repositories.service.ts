import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { BadRequestError, NotFoundError } from '../common/errors';
import { getDb } from '../db';
import {
  type ConnectedRepositoryRow,
  connectedRepositories,
  repositoryTrees,
} from '../db/schema';
import { githubClient, parseRepositoryReference } from '../github/github.client';
import type {
  ConnectedRepository,
  GitHubAvailableRepo,
  RepoDetailsResponse,
  RepoFileContent,
  RepoLanguageStat,
  RepoTreeEntry,
  RepoTreeResponse,
} from '../types/models';
import { authService } from './auth.service';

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
  'pubspec.yaml',
  'dockerfile',
  'docker-compose.yml',
  'docker-compose.yaml',
  'makefile',
  'src/main.ts',
  'src/index.ts',
  'src/app.ts',
  'app/main.py',
  'main.go',
  'lib/main.dart',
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

  const workflow = blobs.find(
    (entry) =>
      entry.path.toLowerCase().startsWith('.github/workflows/') &&
      (entry.path.endsWith('.yml') || entry.path.endsWith('.yaml')),
  );
  if (workflow && !detected.includes(workflow.path)) {
    detected.push(workflow.path);
  }

  return detected.slice(0, 12);
}

export class RepositoriesService {
  async listAvailableGitHubRepos(
    userId: string,
    page = 1,
    perPage = 30,
    search = '',
  ): Promise<GitHubAvailableRepo[]> {
    const token = await authService.getDecryptedTokenForUser(userId);
    const repos = await githubClient.listUserRepositories(token, page, perPage);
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
    const rows = await getDb()
      .select()
      .from(connectedRepositories)
      .where(eq(connectedRepositories.userId, userId))
      .orderBy(desc(connectedRepositories.updatedAt));

    return rows.map((row) => this.toConnectedRepository(row));
  }

  async connectRepository(userId: string, repoInput: string): Promise<ConnectedRepository> {
    const { owner, repo } = parseRepositoryReference(repoInput);
    const token = await authService.getDecryptedTokenForUser(userId);

    const [metadata, languages] = await Promise.all([
      githubClient.getRepository(token, owner, repo),
      githubClient.getRepositoryLanguages(token, owner, repo),
    ]);

    const now = new Date();
    const [saved] = await getDb()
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

    try {
      await this.fetchAndCacheTree(token, saved, saved.defaultBranch);
    } catch {
      // Tree can still be fetched on demand inside the explorer.
    }

    return this.toConnectedRepository(saved);
  }

  async getRepositoryDetails(userId: string, repositoryId: string): Promise<RepoDetailsResponse> {
    const repoRow = await this.requireOwnedRepository(userId, repositoryId);
    const token = await authService.getDecryptedTokenForUser(userId);

    const [branches, contributors, tree] = await Promise.all([
      githubClient.getRepositoryBranches(token, repoRow.owner, repoRow.name),
      githubClient.getRepositoryContributors(token, repoRow.owner, repoRow.name),
      this.getRepositoryTree(userId, repositoryId, { branch: repoRow.defaultBranch }).catch(
        () => null,
      ),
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
    const token = await authService.getDecryptedTokenForUser(userId);

    if (options.path !== undefined) {
      const entries = await githubClient.getDirectoryEntries(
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
      const [cached] = await getDb()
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
    const token = await authService.getDecryptedTokenForUser(userId);
    const targetRef = ref?.trim() || repoRow.defaultBranch;

    return githubClient.getFileContent(token, repoRow.owner, repoRow.name, filePath, targetRef);
  }

  async syncRepository(
    userId: string,
    repositoryId: string,
    branch?: string,
  ): Promise<{ repository: ConnectedRepository; tree: RepoTreeResponse }> {
    const repoRow = await this.requireOwnedRepository(userId, repositoryId);
    const token = await authService.getDecryptedTokenForUser(userId);

    const [metadata, languages] = await Promise.all([
      githubClient.getRepository(token, repoRow.owner, repoRow.name),
      githubClient.getRepositoryLanguages(token, repoRow.owner, repoRow.name),
    ]);

    const now = new Date();
    const [updated] = await getDb()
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
    await getDb()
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
    const treeResult = await githubClient.getGitTree(
      token,
      repoRow.owner,
      repoRow.name,
      branch,
    );

    const now = new Date();
    const [savedTree] = await getDb()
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

  async requireOwnedRepository(
    userId: string,
    repositoryId: string,
  ): Promise<ConnectedRepositoryRow> {
    const parsedId = uuidSchema.safeParse(repositoryId);
    if (!parsedId.success) {
      throw new BadRequestError('Invalid repository identifier.');
    }

    const [row] = await getDb()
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
      throw new NotFoundError('Connected repository not found.');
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

export const repositoriesService = new RepositoriesService();
