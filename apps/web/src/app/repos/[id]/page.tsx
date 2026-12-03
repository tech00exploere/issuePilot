'use client';

import type {
  AuthUser,
  CodeCitation,
  RepoDetailsResponse,
  RepoFileContent,
  RepoTreeEntry,
  RepoTreeResponse,
  RepositoryIndexStatusResponse,
} from '@issuepilot/shared';
import {
  AlertCircle,
  ArrowLeft,
  CircleDot,
  Compass,
  ExternalLink,
  FileCode2,
  GitBranch,
  GitFork,
  GitPullRequest,
  Lock,
  MessageSquareCode,
  RefreshCw,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { CodeViewer, type HighlightLineRange } from '@/components/CodeViewer';
import { CodebaseQaPanel } from '@/components/CodebaseQaPanel';
import { FileTreeExplorer } from '@/components/FileTreeExplorer';
import { LanguageBar } from '@/components/LanguageBar';
import { Navbar } from '@/components/Navbar';
import {
  ApiError,
  getCurrentUser,
  getRepositoryDetails,
  getRepositoryFile,
  getRepositoryIndexStatus,
  getRepositoryTree,
  syncRepository,
} from '@/lib/api';

type WorkspaceTab = 'explorer' | 'qa';

export default function RepositoryExplorerPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const repositoryId = params.id;

  const [user, setUser] = useState<AuthUser | null>(null);
  const [details, setDetails] = useState<RepoDetailsResponse | null>(null);
  const [tree, setTree] = useState<RepoTreeResponse | null>(null);
  const [indexStatus, setIndexStatus] = useState<RepositoryIndexStatusResponse | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('explorer');
  const [activeBranch, setActiveBranch] = useState<string>('');
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [highlightRange, setHighlightRange] = useState<HighlightLineRange | null>(null);
  const [fileContent, setFileContent] = useState<RepoFileContent | null>(null);

  const [loadingPage, setLoadingPage] = useState(true);
  const [loadingTree, setLoadingTree] = useState(false);
  const [loadingFile, setLoadingFile] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [pageError, setPageError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const openFile = useCallback(
    async (
      filePath: string,
      refBranch: string,
      citationHighlight: HighlightLineRange | null = null,
    ) => {
      setSelectedPath(filePath);
      setHighlightRange(citationHighlight);
      setLoadingFile(true);
      setFileError(null);
      try {
        const loaded = await getRepositoryFile(repositoryId, filePath, refBranch);
        setFileContent(loaded);
      } catch (error) {
        setFileContent(null);
        setFileError(error instanceof ApiError ? error.message : 'Failed to fetch file content.');
      } finally {
        setLoadingFile(false);
      }
    },
    [repositoryId],
  );

  const loadWorkspace = useCallback(async () => {
    setLoadingPage(true);
    setPageError(null);
    try {
      const currentUser = await getCurrentUser();
      if (!currentUser) {
        router.replace('/');
        return;
      }
      setUser(currentUser);

      const [repoDetails, repoIndexStatus] = await Promise.all([
        getRepositoryDetails(repositoryId),
        getRepositoryIndexStatus(repositoryId).catch(() => null),
      ]);
      setDetails(repoDetails);
      if (repoIndexStatus) {
        setIndexStatus(repoIndexStatus);
      }

      const defaultBranch = repoDetails.repository.defaultBranch;
      setActiveBranch(defaultBranch);

      setLoadingTree(true);
      const repoTree = await getRepositoryTree(repositoryId, { branch: defaultBranch });
      setTree(repoTree);
      setLoadingTree(false);

      const readmePath =
        repoDetails.keyFiles.find((file) => file.toLowerCase() === 'readme.md') ??
        repoDetails.keyFiles[0] ??
        null;

      if (readmePath) {
        void openFile(readmePath, defaultBranch);
      }
    } catch (error) {
      setPageError(
        error instanceof ApiError ? error.message : 'Failed to load repository explorer.',
      );
    } finally {
      setLoadingPage(false);
      setLoadingTree(false);
    }
  }, [openFile, repositoryId, router]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleBranchChange = async (newBranch: string) => {
    setActiveBranch(newBranch);
    setLoadingTree(true);
    setFileContent(null);
    setSelectedPath(null);
    setHighlightRange(null);
    try {
      const branchTree = await getRepositoryTree(repositoryId, { branch: newBranch });
      setTree(branchTree);

      const readme = branchTree.entries.find(
        (entry) => entry.type === 'blob' && entry.path.toLowerCase() === 'readme.md',
      );
      if (readme) {
        void openFile(readme.path, newBranch);
      }
    } catch (error) {
      setPageError(error instanceof ApiError ? error.message : 'Failed to switch branch.');
    } finally {
      setLoadingTree(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    setPageError(null);
    try {
      const synced = await syncRepository(repositoryId, activeBranch);
      setTree(synced.tree);
      const refreshedDetails = await getRepositoryDetails(repositoryId);
      setDetails(refreshedDetails);
    } catch (error) {
      setPageError(error instanceof ApiError ? error.message : 'Failed to sync repository.');
    } finally {
      setSyncing(false);
    }
  };

  const handleExpandTruncatedFolder = async (folderPath: string): Promise<RepoTreeEntry[]> => {
    const res = await getRepositoryTree(repositoryId, {
      branch: activeBranch,
      path: folderPath,
    });
    return res.entries;
  };

  const handleOpenCitation = (citation: CodeCitation) => {
    const targetBranch = indexStatus?.indexedBranch || activeBranch;
    setActiveTab('explorer');
    if (targetBranch && targetBranch !== activeBranch) {
      setActiveBranch(targetBranch);
    }
    void openFile(citation.filePath, targetBranch, {
      startLine: citation.startLine,
      endLine: citation.endLine,
    });
  };

  if (loadingPage) {
    return (
      <div className="min-h-screen bg-[#090d16]">
        <Navbar user={user} />
        <div className="flex h-[75vh] items-center justify-center text-sm text-slate-400">
          Loading repository metadata and file tree...
        </div>
      </div>
    );
  }

  if (pageError || !details) {
    return (
      <div className="min-h-screen bg-[#090d16]">
        <Navbar user={user} />
        <div className="mx-auto max-w-3xl px-4 py-12">
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-200">
            <div className="flex items-center gap-2 font-semibold text-rose-300">
              <AlertCircle className="h-4 w-4" />
              Could not open repository workspace
            </div>
            <p className="mt-2">{pageError || 'Repository not found.'}</p>
            <Link
              href="/dashboard"
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { repository, languageStats, branches, contributors, keyFiles } = details;
  const effectiveIndexStatus = indexStatus?.indexStatus ?? repository.indexStatus;

  return (
    <div className="min-h-screen bg-[#090d16]">
      <Navbar user={user} />

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
        {/* Top Repository Header */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1 text-xs text-slate-300 transition hover:border-slate-700 hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Dashboard
                </Link>
                <h1 className="truncate text-xl font-bold text-white">{repository.fullName}</h1>
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                  {repository.isPrivate && <Lock className="h-3 w-3 text-amber-300" />}
                  {repository.isPrivate ? 'Private' : 'Public'}
                </span>
              </div>

              {repository.description && (
                <p className="max-w-3xl text-sm text-slate-400">{repository.description}</p>
              )}

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-300">
                <span className="flex items-center gap-1">
                  <Star className="h-3.5 w-3.5 text-amber-400" />
                  {repository.starsCount.toLocaleString()} stars
                </span>
                <span className="flex items-center gap-1">
                  <GitFork className="h-3.5 w-3.5 text-slate-400" />
                  {repository.forksCount.toLocaleString()} forks
                </span>
                <span className="flex items-center gap-1">
                  <CircleDot className="h-3.5 w-3.5 text-emerald-400" />
                  {repository.openIssuesCount.toLocaleString()} open issues
                </span>
                {tree && (
                  <span className="font-mono text-slate-400">
                    {tree.totalEntries.toLocaleString()} tree items
                    {tree.commitSha ? ` · ${tree.commitSha.slice(0, 7)}` : ''}
                  </span>
                )}
              </div>

              {repository.topics.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {repository.topics.slice(0, 8).map((topic) => (
                    <span
                      key={topic}
                      className="rounded-full bg-indigo-500/10 px-2.5 py-0.5 text-[11px] text-indigo-300 ring-1 ring-indigo-500/20"
                    >
                      {topic}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5">
                <GitBranch className="h-3.5 w-3.5 text-slate-400" />
                <select
                  aria-label="Select branch"
                  value={activeBranch}
                  onChange={(e) => void handleBranchChange(e.target.value)}
                  className="bg-transparent font-mono text-xs text-slate-200 focus:outline-none"
                >
                  {branches.length > 0 ? (
                    branches.map((branch) => (
                      <option key={branch.name} value={branch.name} className="bg-slate-900">
                        {branch.name}
                      </option>
                    ))
                  ) : (
                    <option value={repository.defaultBranch} className="bg-slate-900">
                      {repository.defaultBranch}
                    </option>
                  )}
                </select>
              </div>

              <button
                type="button"
                onClick={() => void handleSync()}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-700 hover:bg-slate-800 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Syncing...' : 'Refresh Tree'}
              </button>

              <a
                href={repository.htmlUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-700"
              >
                View on GitHub
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* Workspace Tabs */}
          <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-800/80 pt-4">
            <button
              type="button"
              onClick={() => setActiveTab('explorer')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'explorer'
                  ? 'bg-indigo-600/20 text-indigo-300 ring-1 ring-indigo-500/40'
                  : 'border border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5" />
              Code Explorer
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('qa')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'qa'
                  ? 'bg-indigo-600/20 text-indigo-300 ring-1 ring-indigo-500/40'
                  : 'border border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              <MessageSquareCode className="h-3.5 w-3.5" />
              AI Codebase Q&amp;A
              <span
                className={`h-2 w-2 rounded-full ${
                  effectiveIndexStatus === 'ready'
                    ? 'bg-emerald-400'
                    : effectiveIndexStatus === 'indexing'
                      ? 'animate-pulse bg-indigo-400'
                      : effectiveIndexStatus === 'failed'
                        ? 'bg-rose-400'
                        : 'bg-slate-600'
                }`}
              />
            </button>

            <span
              title="Coming in Phase 3: Beginner Issue Discovery & Task Breakdown"
              className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-1.5 text-xs text-slate-500"
            >
              <Compass className="h-3.5 w-3.5" />
              Issue Assistant (Phase 3)
            </span>
            <span
              title="Coming in Phase 4: PR & Contribution Tracking"
              className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-1.5 text-xs text-slate-500"
            >
              <GitPullRequest className="h-3.5 w-3.5" />
              Contributions (Phase 4)
            </span>
          </div>
        </section>

        {activeTab === 'qa' ? (
          <CodebaseQaPanel
            repositoryId={repositoryId}
            repoFullName={repository.fullName}
            activeBranch={activeBranch}
            initialStatus={indexStatus}
            onStatusChange={setIndexStatus}
            onOpenCitation={handleOpenCitation}
          />
        ) : (
          <>
            {/* Insights Row: Languages, Key Starting Files, Contributors */}
            <section className="grid gap-4 lg:grid-cols-12">
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 lg:col-span-5">
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Languages
                </h2>
                <LanguageBar stats={languageStats} />
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 lg:col-span-4">
                <h2 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                  Recommended Starting Files
                </h2>
                {keyFiles.length === 0 ? (
                  <p className="text-xs text-slate-500">No standard entry files detected yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {keyFiles.map((filePath) => (
                      <button
                        key={filePath}
                        type="button"
                        onClick={() => void openFile(filePath, activeBranch)}
                        className={`rounded-md border px-2 py-1 font-mono text-[11px] transition ${
                          selectedPath === filePath
                            ? 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
                            : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:text-white'
                        }`}
                      >
                        {filePath}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 lg:col-span-3">
                <h2 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <Users className="h-3.5 w-3.5 text-slate-400" />
                  Top Contributors
                </h2>
                {contributors.length === 0 ? (
                  <p className="text-xs text-slate-500">Contributor stats unavailable.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {contributors.slice(0, 8).map((contributor) => (
                      <a
                        key={contributor.login}
                        href={contributor.htmlUrl}
                        target="_blank"
                        rel="noreferrer"
                        title={`${contributor.login} (${contributor.contributions} commits)`}
                        className="group relative"
                      >
                        <img
                          src={contributor.avatarUrl}
                          alt={contributor.login}
                          className="h-8 w-8 rounded-full border border-slate-700 transition group-hover:scale-105 group-hover:border-indigo-400"
                        />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Split IDE Pane: File Tree + Code Viewer */}
            <section className="grid gap-4 lg:grid-cols-12">
              <div className="h-[640px] lg:col-span-4 xl:col-span-3">
                <FileTreeExplorer
                  entries={tree?.entries ?? []}
                  truncated={tree?.truncated ?? false}
                  selectedPath={selectedPath}
                  loading={loadingTree}
                  onSelectFile={(path) => void openFile(path, activeBranch)}
                  onExpandTruncatedFolder={handleExpandTruncatedFolder}
                />
              </div>

              <div className="min-h-[640px] lg:col-span-8 xl:col-span-9">
                <CodeViewer
                  file={fileContent}
                  loading={loadingFile}
                  error={fileError}
                  highlightRange={highlightRange}
                />
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
