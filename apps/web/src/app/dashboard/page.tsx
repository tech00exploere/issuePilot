'use client';

import type {
  AuthUser,
  ConnectedRepository,
  GitHubAvailableRepo,
} from '@issuepilot/shared';
import {
  AlertCircle,
  ArrowRight,
  CircleDot,
  FolderGit2,
  GitFork,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navbar } from '@/components/Navbar';
import {
  ApiError,
  connectRepository,
  disconnectRepository,
  getCurrentUser,
  listAvailableGitHubRepos,
  listConnectedRepositories,
  syncRepository,
} from '@/lib/api';
import { getLanguageColor } from '@/lib/file-tree';

const STARTER_REPOS = [
  'immich-app/immich',
  'TwiN/gatus',
  'expressjs/express',
  'fastapi/fastapi',
];

export default function DashboardPage() {
  const router = useRouter();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [connectedRepos, setConnectedRepos] = useState<ConnectedRepository[]>([]);
  const [availableRepos, setAvailableRepos] = useState<GitHubAvailableRepo[]>([]);
  const [loadingPage, setLoadingPage] = useState(true);
  const [loadingAvailable, setLoadingAvailable] = useState(false);

  const [manualInput, setManualInput] = useState('');
  const [repoSearch, setRepoSearch] = useState('');
  const [connectingKey, setConnectingKey] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoadingPage(true);
    try {
      const currentUser = await getCurrentUser();
      if (!currentUser) {
        router.replace('/');
        return;
      }
      setUser(currentUser);

      const connected = await listConnectedRepositories();
      setConnectedRepos(connected);

      setLoadingAvailable(true);
      listAvailableGitHubRepos('', 1)
        .then((repos) => setAvailableRepos(repos))
        .catch(() => setAvailableRepos([]))
        .finally(() => setLoadingAvailable(false));
    } catch (error) {
      setErrorBanner(
        error instanceof ApiError ? error.message : 'Failed to load dashboard data.',
      );
    } finally {
      setLoadingPage(false);
    }
  }, [router]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const connectedFullNames = useMemo(
    () => new Set(connectedRepos.map((repo) => repo.fullName.toLowerCase())),
    [connectedRepos],
  );

  const filteredAvailableRepos = useMemo(() => {
    const q = repoSearch.trim().toLowerCase();
    if (!q) return availableRepos;
    return availableRepos.filter(
      (repo) =>
        repo.fullName.toLowerCase().includes(q) ||
        (repo.description?.toLowerCase().includes(q) ?? false) ||
        (repo.primaryLanguage?.toLowerCase().includes(q) ?? false),
    );
  }, [availableRepos, repoSearch]);

  const handleConnect = async (repoRef: string, navigateOnSuccess = false) => {
    const trimmed = repoRef.trim();
    if (!trimmed) return;

    setErrorBanner(null);
    setConnectingKey(trimmed);
    try {
      const repo = await connectRepository(trimmed);
      setConnectedRepos((prev) => {
        const withoutOld = prev.filter((item) => item.id !== repo.id);
        return [repo, ...withoutOld];
      });
      if (trimmed === manualInput.trim()) {
        setManualInput('');
      }
      if (navigateOnSuccess) {
        router.push(`/repos/${repo.id}`);
      }
    } catch (error) {
      setErrorBanner(
        error instanceof ApiError
          ? error.message
          : 'Failed to connect repository. Verify the name and your GitHub permissions.',
      );
    } finally {
      setConnectingKey(null);
    }
  };

  const handleSync = async (repoId: string) => {
    setErrorBanner(null);
    setSyncingId(repoId);
    try {
      const { repository } = await syncRepository(repoId);
      setConnectedRepos((prev) =>
        prev.map((item) => (item.id === repository.id ? repository : item)),
      );
    } catch (error) {
      setErrorBanner(error instanceof ApiError ? error.message : 'Failed to sync repository.');
    } finally {
      setSyncingId(null);
    }
  };

  const handleDisconnect = async (repoId: string) => {
    setErrorBanner(null);
    setRemovingId(repoId);
    try {
      await disconnectRepository(repoId);
      setConnectedRepos((prev) => prev.filter((item) => item.id !== repoId));
    } catch (error) {
      setErrorBanner(
        error instanceof ApiError ? error.message : 'Failed to remove connected repository.',
      );
    } finally {
      setRemovingId(null);
    }
  };

  if (loadingPage) {
    return (
      <div className="min-h-screen bg-[#090d16]">
        <Navbar user={user} />
        <div className="flex h-[70vh] items-center justify-center text-sm text-slate-400">
          Loading your IssuePilot workspace...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090d16]">
      <Navbar user={user} />

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        {errorBanner && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{errorBanner}</span>
          </div>
        )}

        {/* Connect Repository Bar */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <h1 className="text-xl font-bold text-white">Select a repository to contribute to</h1>
              <p className="mt-1 text-sm text-slate-400">
                Paste any GitHub repository URL or <code className="text-slate-300">owner/repo</code>{' '}
                slug, or pick from your GitHub account below.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleConnect(manualInput, true);
            }}
            className="mt-5 flex flex-col gap-3 sm:flex-row"
          >
            <div className="relative flex-1">
              <FolderGit2 className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="e.g. immich-app/immich or https://github.com/TwiN/gatus"
                className="w-full rounded-xl border border-slate-800 bg-slate-950/90 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <button
              type="submit"
              disabled={!manualInput.trim() || connectingKey !== null}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {connectingKey === manualInput.trim() ? 'Connecting...' : 'Connect & Explore'}
            </button>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500">Popular open-source targets:</span>
            {STARTER_REPOS.map((slug) => {
              const alreadyConnected = connectedFullNames.has(slug.toLowerCase());
              return (
                <button
                  key={slug}
                  type="button"
                  disabled={connectingKey !== null}
                  onClick={() => void handleConnect(slug, true)}
                  className="rounded-full border border-slate-800 bg-slate-950/70 px-3 py-1 font-mono text-xs text-slate-300 transition hover:border-indigo-500/50 hover:text-white disabled:opacity-50"
                >
                  {connectingKey === slug
                    ? `Connecting ${slug}...`
                    : alreadyConnected
                      ? `${slug} (Open)`
                      : `+ ${slug}`}
                </button>
              );
            })}
          </div>
        </section>

        {/* Connected Workspaces */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">
              Connected Workspaces ({connectedRepos.length})
            </h2>
          </div>

          {connectedRepos.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-10 text-center">
              <FolderGit2 className="mx-auto h-9 w-9 text-slate-600" />
              <p className="mt-3 text-sm font-medium text-slate-300">
                No repositories connected yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Connect one of the popular repositories above or pick from your GitHub list below.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {connectedRepos.map((repo) => (
                <div
                  key={repo.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-slate-700"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/repos/${repo.id}`}
                          className="block truncate text-base font-semibold text-white hover:text-indigo-300"
                        >
                          {repo.fullName}
                        </Link>
                        <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                          {repo.isPrivate ? (
                            <span className="inline-flex items-center gap-1 text-amber-300">
                              <Lock className="h-3 w-3" /> Private
                            </span>
                          ) : (
                            <span>Public</span>
                          )}
                          <span>·</span>
                          <span className="font-mono">{repo.defaultBranch}</span>
                        </div>
                      </div>
                    </div>

                    <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-xs leading-relaxed text-slate-400">
                      {repo.description || 'No repository description provided.'}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-300">
                      {repo.primaryLanguage && (
                        <span className="flex items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: getLanguageColor(repo.primaryLanguage) }}
                          />
                          {repo.primaryLanguage}
                        </span>
                      )}
                      <span className="flex items-center gap-1 text-slate-400">
                        <Star className="h-3.5 w-3.5" />
                        {repo.starsCount.toLocaleString()}
                      </span>
                      <span className="flex items-center gap-1 text-slate-400">
                        <GitFork className="h-3.5 w-3.5" />
                        {repo.forksCount.toLocaleString()}
                      </span>
                      <span className="flex items-center gap-1 text-slate-400">
                        <CircleDot className="h-3.5 w-3.5" />
                        {repo.openIssuesCount.toLocaleString()}
                      </span>
                    </div>

                    <div className="mt-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ${
                          repo.indexStatus === 'ready'
                            ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30'
                            : repo.indexStatus === 'indexing'
                              ? 'bg-indigo-500/10 text-indigo-300 ring-indigo-500/30'
                              : repo.indexStatus === 'failed'
                                ? 'bg-rose-500/10 text-rose-300 ring-rose-500/30'
                                : 'bg-slate-800 text-slate-400 ring-slate-700'
                        }`}
                      >
                        {repo.indexStatus === 'ready'
                          ? `AI Indexed · ${repo.indexedChunksCount.toLocaleString()} chunks`
                          : repo.indexStatus === 'indexing'
                            ? 'AI Indexing...'
                            : repo.indexStatus === 'failed'
                              ? 'AI Index Failed'
                              : 'Not Indexed for AI Q&A'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-4">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleSync(repo.id)}
                        disabled={syncingId === repo.id}
                        title="Sync metadata and file tree"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-300 transition hover:border-slate-700 hover:text-white disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${syncingId === repo.id ? 'animate-spin' : ''}`}
                        />
                        Sync
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDisconnect(repo.id)}
                        disabled={removingId === repo.id}
                        title="Remove from IssuePilot"
                        className="inline-flex items-center rounded-lg border border-slate-800 bg-slate-950 p-1.5 text-slate-400 transition hover:border-rose-500/40 hover:text-rose-300 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <Link
                      href={`/repos/${repo.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600/20 px-3 py-1.5 text-xs font-semibold text-indigo-300 ring-1 ring-indigo-500/30 transition hover:bg-indigo-600 hover:text-white"
                    >
                      Open Explorer
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* User's GitHub Repositories */}
        <section className="space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-semibold text-white">Your GitHub Repositories</h2>
              <p className="text-xs text-slate-400">
                Recent repositories accessible with your current GitHub authorization.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={repoSearch}
                onChange={(e) => setRepoSearch(e.target.value)}
                placeholder="Search your repositories..."
                className="w-full rounded-lg border border-slate-800 bg-slate-900 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {loadingAvailable ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-6 text-center text-xs text-slate-400">
              Fetching your GitHub repositories...
            </div>
          ) : filteredAvailableRepos.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-6 text-center text-xs text-slate-500">
              No accessible repositories matched your filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/40">
              {filteredAvailableRepos.map((repo) => {
                const isConnected = connectedFullNames.has(repo.fullName.toLowerCase());
                return (
                  <div
                    key={repo.githubRepoId}
                    className="flex flex-col justify-between gap-3 p-4 transition hover:bg-slate-900/80 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-slate-100">
                          {repo.fullName}
                        </span>
                        {repo.isPrivate && (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                            Private
                          </span>
                        )}
                        {repo.primaryLanguage && (
                          <span className="hidden items-center gap-1 text-xs text-slate-400 sm:inline-flex">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: getLanguageColor(repo.primaryLanguage) }}
                            />
                            {repo.primaryLanguage}
                          </span>
                        )}
                      </div>
                      {repo.description && (
                        <p className="mt-1 truncate text-xs text-slate-400">{repo.description}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span className="flex items-center gap-1 text-xs text-slate-400">
                        <Star className="h-3.5 w-3.5" />
                        {repo.starsCount.toLocaleString()}
                      </span>
                      <button
                        type="button"
                        disabled={connectingKey !== null}
                        onClick={() => void handleConnect(repo.fullName, true)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          isConnected
                            ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                            : 'bg-slate-800 text-white hover:bg-indigo-600'
                        }`}
                      >
                        {connectingKey === repo.fullName
                          ? 'Connecting...'
                          : isConnected
                            ? 'Open Workspace'
                            : 'Connect'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
