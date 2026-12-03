import {
  BadGatewayError,
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../common/errors';
import { getEnv } from '../config/env';
import type {
  GitHubAvailableRepo,
  GitHubIssueComment,
  RepoBranch,
  RepoContributor,
  RepoFileContent,
  RepoTreeEntry,
} from '../types/models';
import type {
  GitHubBranchPayload,
  GitHubContentPayload,
  GitHubContributorPayload,
  GitHubEmailEntry,
  GitHubIssueCommentPayload,
  GitHubIssuePayload,
  GitHubPullRequestPayload,
  GitHubPullRequestReviewPayload,
  GitHubRepoPayload,
  GitHubSearchIssuesResponsePayload,
  GitHubTreeResponsePayload,
  GitHubUserProfile,
} from './github.types';

const GITHUB_API_BASE = 'https://api.github.com';
const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.bmp',
  '.tiff',
  '.pdf',
  '.zip',
  '.tar',
  '.gz',
  '.7z',
  '.woff',
  '.woff2',
  '.ttf',
  '.eot',
  '.otf',
  '.mp3',
  '.mp4',
  '.wav',
  '.mov',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.wasm',
  '.bin',
  '.pyc',
]);

const MAX_DECODABLE_FILE_BYTES = 1_000_000;

export function parseRepositoryReference(input: string): { owner: string; repo: string } {
  const trimmed = input.trim().replace(/\/+$/, '').replace(/\.git$/i, '');
  if (!trimmed) {
    throw new BadRequestError('Repository reference cannot be empty.');
  }

  let candidate = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(trimmed);
    } catch {
      throw new BadRequestError('Invalid repository URL.');
    }
    if (!/^(www\.)?github\.com$/i.test(parsedUrl.hostname)) {
      throw new BadRequestError('Only github.com repository URLs are supported.');
    }
    const segments = parsedUrl.pathname.split('/').filter(Boolean);
    if (segments.length < 2) {
      throw new BadRequestError('GitHub URL must include owner and repository name.');
    }
    candidate = `${segments[0]}/${segments[1].replace(/\.git$/i, '')}`;
  }

  const parts = candidate.split('/').filter(Boolean);
  if (parts.length !== 2) {
    throw new BadRequestError(
      'Enter a repository as owner/repo or a full https://github.com/owner/repo URL.',
    );
  }

  const [owner, repo] = parts;
  const validName = /^[A-Za-z0-9_.-]+$/;
  if (!validName.test(owner) || !validName.test(repo)) {
    throw new BadRequestError('Repository owner or name contains invalid characters.');
  }

  return { owner, repo };
}

export function isLikelyBinaryFile(filePath: string, buffer: Buffer): boolean {
  const lower = filePath.toLowerCase();
  const dotIndex = lower.lastIndexOf('.');
  if (dotIndex !== -1 && BINARY_EXTENSIONS.has(lower.slice(dotIndex))) {
    return true;
  }
  const sampleLength = Math.min(buffer.length, 4096);
  for (let i = 0; i < sampleLength; i += 1) {
    if (buffer[i] === 0) {
      return true;
    }
  }
  return false;
}

export class GitHubClient {
  private async request<T>(
    path: string,
    token: string,
    init?: RequestInit,
  ): Promise<{ data: T; headers: Headers }> {
    const url = path.startsWith('http') ? path : `${GITHUB_API_BASE}${path}`;
    const response = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'IssuePilot-App',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init?.headers ?? {}),
      },
      signal: AbortSignal.timeout(15_000),
    });

    if (response.status === 401) {
      throw new UnauthorizedError('GitHub token is invalid or expired.');
    }
    if (response.status === 403) {
      const remaining = response.headers.get('x-ratelimit-remaining');
      if (remaining === '0') {
        throw new ForbiddenError('GitHub API rate limit exceeded. Please try again later.');
      }
      throw new ForbiddenError('GitHub access forbidden for this resource or token scope.');
    }
    if (response.status === 404) {
      throw new NotFoundError('Requested GitHub resource was not found.');
    }
    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new BadGatewayError(
        `GitHub API request failed (${response.status}): ${errorText || response.statusText}`,
      );
    }

    if (response.status === 204) {
      return { data: undefined as T, headers: response.headers };
    }

    const data = (await response.json()) as T;
    return { data, headers: response.headers };
  }

  async exchangeOAuthCode(code: string): Promise<{ accessToken: string; scope: string }> {
    const env = getEnv();
    const response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'IssuePilot-App',
      },
      body: JSON.stringify({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: env.GITHUB_CALLBACK_URL,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      throw new BadGatewayError('Failed to exchange GitHub OAuth code.');
    }

    const payload = (await response.json()) as {
      access_token?: string;
      scope?: string;
      error?: string;
      error_description?: string;
    };

    if (!payload.access_token) {
      throw new UnauthorizedError(
        payload.error_description || payload.error || 'GitHub OAuth did not return an access token.',
      );
    }

    return {
      accessToken: payload.access_token,
      scope: payload.scope ?? '',
    };
  }

  async getAuthenticatedUser(token: string): Promise<{
    profile: GitHubUserProfile;
    scopes: string[];
    primaryEmail: string | null;
  }> {
    const { data: profile, headers } = await this.request<GitHubUserProfile>('/user', token);
    const rawScopes = headers.get('x-oauth-scopes') ?? '';
    const scopes = rawScopes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    let primaryEmail = profile.email ?? null;
    if (!primaryEmail) {
      try {
        const { data: emails } = await this.request<GitHubEmailEntry[]>('/user/emails', token);
        const primary = emails.find((item) => item.primary && item.verified) ?? emails[0];
        primaryEmail = primary?.email ?? null;
      } catch {
        // Fine-grained PATs or minimal OAuth scopes may omit user:email access.
      }
    }

    return { profile, scopes, primaryEmail };
  }

  async listUserRepositories(
    token: string,
    page = 1,
    perPage = 30,
  ): Promise<GitHubAvailableRepo[]> {
    const { data } = await this.request<GitHubRepoPayload[]>(
      `/user/repos?sort=updated&direction=desc&per_page=${perPage}&page=${page}&affiliation=owner,collaborator,organization_member`,
      token,
    );

    return data.map((repo) => this.mapAvailableRepo(repo));
  }

  async getRepository(token: string, owner: string, repo: string): Promise<GitHubAvailableRepo> {
    const { data } = await this.request<GitHubRepoPayload>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
      token,
    );
    return this.mapAvailableRepo(data);
  }

  async getRepositoryLanguages(
    token: string,
    owner: string,
    repo: string,
  ): Promise<Record<string, number>> {
    const { data } = await this.request<Record<string, number>>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/languages`,
      token,
    );
    return data ?? {};
  }

  async getRepositoryBranches(
    token: string,
    owner: string,
    repo: string,
  ): Promise<RepoBranch[]> {
    const { data } = await this.request<GitHubBranchPayload[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=50`,
      token,
    );

    return (data ?? []).map((branch) => ({
      name: branch.name,
      commitSha: branch.commit.sha,
      protected: branch.protected,
    }));
  }

  async getRepositoryContributors(
    token: string,
    owner: string,
    repo: string,
  ): Promise<RepoContributor[]> {
    try {
      const { data } = await this.request<GitHubContributorPayload[]>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contributors?per_page=10`,
        token,
      );
      if (!Array.isArray(data)) {
        return [];
      }
      return data
        .filter((item): item is Required<GitHubContributorPayload> => Boolean(item.login))
        .map((item) => ({
          login: item.login,
          avatarUrl: item.avatar_url ?? '',
          htmlUrl: item.html_url ?? '',
          contributions: item.contributions,
        }));
    } catch {
      return [];
    }
  }

  async getGitTree(
    token: string,
    owner: string,
    repo: string,
    branch: string,
  ): Promise<{ commitSha: string; truncated: boolean; entries: RepoTreeEntry[] }> {
    const encodedOwner = encodeURIComponent(owner);
    const encodedRepo = encodeURIComponent(repo);
    const encodedBranch = branch.split('/').map(encodeURIComponent).join('/');

    const { data: branchInfo } = await this.request<GitHubBranchPayload>(
      `/repos/${encodedOwner}/${encodedRepo}/branches/${encodedBranch}`,
      token,
    );

    const commitSha = branchInfo.commit.sha;
    const treeRef = branchInfo.commit.commit?.tree?.sha ?? commitSha;

    const { data: treePayload } = await this.request<GitHubTreeResponsePayload>(
      `/repos/${encodedOwner}/${encodedRepo}/git/trees/${encodeURIComponent(treeRef)}?recursive=1`,
      token,
    );

    const entries: RepoTreeEntry[] = treePayload.tree
      .filter((item): item is typeof item & { type: 'blob' | 'tree' } => {
        return item.type === 'blob' || item.type === 'tree';
      })
      .map((item) => {
        const lastSlash = item.path.lastIndexOf('/');
        return {
          path: item.path,
          name: lastSlash === -1 ? item.path : item.path.slice(lastSlash + 1),
          type: item.type,
          sha: item.sha,
          size: typeof item.size === 'number' ? item.size : null,
        };
      });

    return {
      commitSha,
      truncated: Boolean(treePayload.truncated),
      entries,
    };
  }

  async getDirectoryEntries(
    token: string,
    owner: string,
    repo: string,
    dirPath: string,
    ref: string,
  ): Promise<RepoTreeEntry[]> {
    const encodedOwner = encodeURIComponent(owner);
    const encodedRepo = encodeURIComponent(repo);
    const normalizedPath = dirPath.replace(/^\/+|\/+$/g, '');
    const pathSegment = normalizedPath
      ? `/${normalizedPath.split('/').map(encodeURIComponent).join('/')}`
      : '';

    const { data } = await this.request<GitHubContentPayload | GitHubContentPayload[]>(
      `/repos/${encodedOwner}/${encodedRepo}/contents${pathSegment}?ref=${encodeURIComponent(ref)}`,
      token,
    );

    if (!Array.isArray(data)) {
      throw new BadRequestError('Requested path is a file, not a directory.');
    }

    return data
      .filter((item) => item.type === 'file' || item.type === 'dir')
      .map((item) => ({
        path: item.path,
        name: item.name,
        type: item.type === 'dir' ? 'tree' : 'blob',
        sha: item.sha,
        size: item.type === 'dir' ? null : item.size,
      }));
  }

  async getFileContent(
    token: string,
    owner: string,
    repo: string,
    filePath: string,
    ref: string,
  ): Promise<RepoFileContent> {
    const normalizedPath = filePath.replace(/^\/+/, '');
    if (!normalizedPath || normalizedPath.includes('..')) {
      throw new BadRequestError('Invalid file path.');
    }

    const encodedOwner = encodeURIComponent(owner);
    const encodedRepo = encodeURIComponent(repo);
    const encodedPath = normalizedPath.split('/').map(encodeURIComponent).join('/');

    const { data } = await this.request<GitHubContentPayload | GitHubContentPayload[]>(
      `/repos/${encodedOwner}/${encodedRepo}/contents/${encodedPath}?ref=${encodeURIComponent(ref)}`,
      token,
    );

    if (Array.isArray(data) || data.type !== 'file') {
      throw new BadRequestError('Requested path does not point to a file.');
    }

    const htmlUrl =
      data.html_url ?? `https://github.com/${owner}/${repo}/blob/${ref}/${normalizedPath}`;

    if (data.size > MAX_DECODABLE_FILE_BYTES || !data.content) {
      return {
        path: data.path,
        name: data.name,
        sha: data.sha,
        size: data.size,
        encoding: 'binary',
        content: null,
        isBinary: false,
        isTooLarge: data.size > MAX_DECODABLE_FILE_BYTES,
        htmlUrl,
      };
    }

    const cleanedBase64 = data.content.replace(/\n/g, '');
    const buffer = Buffer.from(cleanedBase64, 'base64');
    const binary = isLikelyBinaryFile(data.path, buffer);

    return {
      path: data.path,
      name: data.name,
      sha: data.sha,
      size: data.size,
      encoding: binary ? 'binary' : 'utf-8',
      content: binary ? null : buffer.toString('utf8'),
      isBinary: binary,
      isTooLarge: false,
      htmlUrl,
    };
  }

  async listRepositoryIssues(
    token: string,
    owner: string,
    repo: string,
    options: { state?: 'open' | 'closed' | 'all'; page?: number; perPage?: number } = {},
  ): Promise<GitHubIssuePayload[]> {
    const state = options.state ?? 'open';
    const page = options.page ?? 1;
    const perPage = options.perPage ?? 40;

    const { data } = await this.request<GitHubIssuePayload[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues?state=${encodeURIComponent(state)}&sort=updated&direction=desc&per_page=${perPage}&page=${page}`,
      token,
    );

    // GitHub's /issues endpoint returns both issues and pull requests; filter out PRs.
    return (data ?? []).filter((item) => !item.pull_request);
  }

  async getRepositoryIssue(
    token: string,
    owner: string,
    repo: string,
    issueNumber: number,
  ): Promise<GitHubIssuePayload> {
    const { data } = await this.request<GitHubIssuePayload>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues/${issueNumber}`,
      token,
    );

    if (data.pull_request) {
      throw new BadRequestError(`#${issueNumber} is a pull request, not a GitHub issue.`);
    }

    return data;
  }

  async listIssueComments(
    token: string,
    owner: string,
    repo: string,
    issueNumber: number,
  ): Promise<GitHubIssueComment[]> {
    try {
      const { data } = await this.request<GitHubIssueCommentPayload[]>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues/${issueNumber}/comments?per_page=15`,
        token,
      );

      return (data ?? []).map((comment) => ({
        id: comment.id,
        authorLogin: comment.user?.login ?? 'ghost',
        authorAvatarUrl: comment.user?.avatar_url ?? null,
        body: comment.body ?? '',
        htmlUrl: comment.html_url,
        createdAt: comment.created_at,
      }));
    } catch {
      return [];
    }
  }

  private mapAvailableRepo(repo: GitHubRepoPayload): GitHubAvailableRepo {
    return {
      githubRepoId: repo.id,
      owner: repo.owner.login,
      name: repo.name,
      fullName: repo.full_name,
      description: repo.description ?? null,
      defaultBranch: repo.default_branch,
      isPrivate: repo.private,
      htmlUrl: repo.html_url,
      primaryLanguage: repo.language ?? null,
      starsCount: repo.stargazers_count,
      forksCount: repo.forks_count,
      openIssuesCount: repo.open_issues_count,
      topics: repo.topics ?? [],
      updatedAt: repo.updated_at,
    };
  }
  async listRepositoryPullRequests(
    token: string,
    owner: string,
    repo: string,
    options?: { state?: 'open' | 'closed' | 'all'; perPage?: number },
  ): Promise<GitHubPullRequestPayload[]> {
    const state = options?.state ?? 'all';
    const perPage = Math.min(Math.max(options?.perPage ?? 30, 1), 100);
    const { data } = await this.request<GitHubPullRequestPayload[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls?state=${state}&sort=updated&direction=desc&per_page=${perPage}`,
      token,
    );
    return data;
  }

  async getPullRequest(
    token: string,
    owner: string,
    repo: string,
    pullNumber: number,
  ): Promise<GitHubPullRequestPayload> {
    const { data } = await this.request<GitHubPullRequestPayload>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${pullNumber}`,
      token,
    );
    return data;
  }

  async listPullRequestReviews(
    token: string,
    owner: string,
    repo: string,
    pullNumber: number,
  ): Promise<GitHubPullRequestReviewPayload[]> {
    const { data } = await this.request<GitHubPullRequestReviewPayload[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${pullNumber}/reviews?per_page=100`,
      token,
    );
    return data;
  }

  async searchIssuesAndPullRequests(
    token: string,
    query: string,
    perPage = 40,
  ): Promise<GitHubSearchIssuesResponsePayload> {
    const clampedPerPage = Math.min(Math.max(perPage, 1), 100);
    const { data } = await this.request<GitHubSearchIssuesResponsePayload>(
      `/search/issues?q=${encodeURIComponent(query)}&sort=updated&order=desc&per_page=${clampedPerPage}`,
      token,
    );
    return data;
  }
}

export const githubClient = new GitHubClient();
