import type {
  AuthConfig,
  AuthUser,
  ConnectedRepository,
  GitHubAvailableRepo,
  QaMessage,
  RepoDetailsResponse,
  RepoFileContent,
  RepoTreeResponse,
  RepositoryIndexStatusResponse,
} from '@issuepilot/shared';

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api').replace(
  /\/+$/,
  '',
);

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    try {
      const payload = (await response.json()) as { message?: string | string[] };
      if (Array.isArray(payload.message)) {
        message = payload.message.join(', ');
      } else if (typeof payload.message === 'string') {
        message = payload.message;
      }
    } catch {
      // Ignore JSON parsing failure on non-JSON error responses.
    }
    throw new ApiError(response.status, message);
  }

  return (await response.json()) as T;
}

export function getGitHubOAuthUrl(includePrivate: boolean): string {
  const params = new URLSearchParams();
  if (includePrivate) {
    params.set('private', 'true');
  }
  const query = params.toString();
  return `${API_BASE}/auth/github${query ? `?${query}` : ''}`;
}

export function getAuthConfig(): Promise<AuthConfig> {
  return apiFetch<AuthConfig>('/auth/config');
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  try {
    const data = await apiFetch<{ user: AuthUser }>('/auth/me');
    return data.user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

export async function loginWithPat(token: string): Promise<AuthUser> {
  const data = await apiFetch<{ user: AuthUser }>('/auth/pat', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
  return data.user;
}

export async function logout(): Promise<void> {
  await apiFetch<{ ok: true }>('/auth/logout', { method: 'POST' });
}

export async function listAvailableGitHubRepos(
  search = '',
  page = 1,
): Promise<GitHubAvailableRepo[]> {
  const params = new URLSearchParams({
    page: String(page),
    perPage: '30',
  });
  if (search.trim()) {
    params.set('search', search.trim());
  }
  const data = await apiFetch<{ repositories: GitHubAvailableRepo[] }>(
    `/repositories/github/available?${params.toString()}`,
  );
  return data.repositories;
}

export async function listConnectedRepositories(): Promise<ConnectedRepository[]> {
  const data = await apiFetch<{ repositories: ConnectedRepository[] }>('/repositories');
  return data.repositories;
}

export async function connectRepository(repository: string): Promise<ConnectedRepository> {
  const data = await apiFetch<{ repository: ConnectedRepository }>('/repositories/connect', {
    method: 'POST',
    body: JSON.stringify({ repository }),
  });
  return data.repository;
}

export function getRepositoryDetails(repositoryId: string): Promise<RepoDetailsResponse> {
  return apiFetch<RepoDetailsResponse>(`/repositories/${repositoryId}`);
}

export function getRepositoryTree(
  repositoryId: string,
  options: { branch?: string; refresh?: boolean; path?: string } = {},
): Promise<RepoTreeResponse> {
  const params = new URLSearchParams();
  if (options.branch) params.set('branch', options.branch);
  if (options.refresh) params.set('refresh', 'true');
  if (options.path !== undefined) params.set('path', options.path);
  const query = params.toString();
  return apiFetch<RepoTreeResponse>(
    `/repositories/${repositoryId}/tree${query ? `?${query}` : ''}`,
  );
}

export async function getRepositoryFile(
  repositoryId: string,
  path: string,
  ref?: string,
): Promise<RepoFileContent> {
  const params = new URLSearchParams({ path });
  if (ref) params.set('ref', ref);
  const data = await apiFetch<{ file: RepoFileContent }>(
    `/repositories/${repositoryId}/file?${params.toString()}`,
  );
  return data.file;
}

export function syncRepository(
  repositoryId: string,
  branch?: string,
): Promise<{ repository: ConnectedRepository; tree: RepoTreeResponse }> {
  const params = new URLSearchParams();
  if (branch) params.set('branch', branch);
  const query = params.toString();
  return apiFetch(`/repositories/${repositoryId}/sync${query ? `?${query}` : ''}`, {
    method: 'POST',
  });
}

export async function disconnectRepository(repositoryId: string): Promise<void> {
  await apiFetch<{ ok: true }>(`/repositories/${repositoryId}`, {
    method: 'DELETE',
  });
}

export function startRepositoryIndexing(
  repositoryId: string,
  branch?: string,
): Promise<RepositoryIndexStatusResponse> {
  return apiFetch<RepositoryIndexStatusResponse>(`/repositories/${repositoryId}/index`, {
    method: 'POST',
    body: JSON.stringify(branch ? { branch } : {}),
  });
}

export function getRepositoryIndexStatus(
  repositoryId: string,
): Promise<RepositoryIndexStatusResponse> {
  return apiFetch<RepositoryIndexStatusResponse>(`/repositories/${repositoryId}/index/status`);
}

export async function listQaMessages(repositoryId: string): Promise<QaMessage[]> {
  const data = await apiFetch<{ messages: QaMessage[] }>(`/repositories/${repositoryId}/qa`);
  return data.messages;
}

export function askCodebaseQuestion(
  repositoryId: string,
  question: string,
): Promise<{ userMessage: QaMessage; assistantMessage: QaMessage }> {
  return apiFetch<{ userMessage: QaMessage; assistantMessage: QaMessage }>(
    `/repositories/${repositoryId}/ask`,
    {
      method: 'POST',
      body: JSON.stringify({ question }),
    },
  );
}

export async function clearQaMessages(repositoryId: string): Promise<void> {
  await apiFetch<{ ok: true }>(`/repositories/${repositoryId}/qa`, {
    method: 'DELETE',
  });
}
