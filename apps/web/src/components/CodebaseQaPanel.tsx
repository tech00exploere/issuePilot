'use client';

import type {
  CodeCitation,
  QaMessage,
  RepositoryIndexStatusResponse,
} from '@issuepilot/shared';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Database,
  FileCode2,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ApiError,
  askCodebaseQuestion,
  clearQaMessages,
  getRepositoryIndexStatus,
  listQaMessages,
  startRepositoryIndexing,
} from '@/lib/api';

interface CodebaseQaPanelProps {
  repositoryId: string;
  repoFullName: string;
  activeBranch: string;
  initialStatus: RepositoryIndexStatusResponse | null;
  onStatusChange: (status: RepositoryIndexStatusResponse) => void;
  onOpenCitation: (citation: CodeCitation) => void;
}

const SUGGESTED_QUESTIONS = [
  'How is this codebase structured and where is the main entry point?',
  'How does authentication or request handling work across modules?',
  'Where are configuration, database models, or core services defined?',
  'How are tests organized and how can I verify changes safely?',
];

export function CodebaseQaPanel({
  repositoryId,
  repoFullName,
  activeBranch,
  initialStatus,
  onStatusChange,
  onOpenCitation,
}: CodebaseQaPanelProps) {
  const [indexStatus, setIndexStatus] = useState<RepositoryIndexStatusResponse | null>(
    initialStatus,
  );
  const [messages, setMessages] = useState<QaMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [startingIndex, setStartingIndex] = useState(false);
  const [questionInput, setQuestionInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setIndexStatus(initialStatus);
  }, [initialStatus]);

  const refreshStatus = useCallback(async () => {
    try {
      const latest = await getRepositoryIndexStatus(repositoryId);
      setIndexStatus(latest);
      onStatusChange(latest);
    } catch {
      // Ignore transient poll errors.
    }
  }, [onStatusChange, repositoryId]);

  useEffect(() => {
    let mounted = true;
    setLoadingMessages(true);

    Promise.all([
      listQaMessages(repositoryId).catch(() => []),
      getRepositoryIndexStatus(repositoryId).catch(() => null),
    ])
      .then(([loadedMessages, latestStatus]) => {
        if (!mounted) return;
        setMessages(loadedMessages);
        if (latestStatus) {
          setIndexStatus(latestStatus);
          onStatusChange(latestStatus);
        }
      })
      .finally(() => {
        if (mounted) setLoadingMessages(false);
      });

    return () => {
      mounted = false;
    };
  }, [onStatusChange, repositoryId]);

  const isIndexing = indexStatus?.indexStatus === 'indexing';
  useEffect(() => {
    if (!isIndexing) return;
    const timer = setInterval(() => {
      void refreshStatus();
    }, 2000);
    return () => clearInterval(timer);
  }, [isIndexing, refreshStatus]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, asking]);

  const handleStartIndexing = async () => {
    setErrorBanner(null);
    setStartingIndex(true);
    try {
      const nextStatus = await startRepositoryIndexing(repositoryId, activeBranch);
      setIndexStatus(nextStatus);
      onStatusChange(nextStatus);
    } catch (error) {
      setErrorBanner(
        error instanceof ApiError
          ? error.message
          : 'Failed to enqueue repository indexing job.',
      );
    } finally {
      setStartingIndex(false);
    }
  };

  const handleAsk = async (rawText?: string) => {
    const question = (rawText ?? questionInput).trim();
    if (!question || asking) return;

    setErrorBanner(null);
    setAsking(true);
    if (!rawText) {
      setQuestionInput('');
    }

    try {
      const { userMessage, assistantMessage } = await askCodebaseQuestion(repositoryId, question);
      setMessages((prev) => [...prev, userMessage, assistantMessage]);
    } catch (error) {
      if (!rawText) {
        setQuestionInput(question);
      }
      setErrorBanner(
        error instanceof ApiError
          ? error.message
          : 'Failed to get an answer from the AI service.',
      );
    } finally {
      setAsking(false);
    }
  };

  const handleClearHistory = async () => {
    setClearing(true);
    setErrorBanner(null);
    try {
      await clearQaMessages(repositoryId);
      setMessages([]);
    } catch (error) {
      setErrorBanner(
        error instanceof ApiError ? error.message : 'Failed to clear conversation history.',
      );
    } finally {
      setClearing(false);
    }
  };

  const latestJob = indexStatus?.latestJob ?? null;
  const isReady =
    indexStatus?.indexStatus === 'ready' && (indexStatus?.indexedChunksCount ?? 0) > 0;
  const progressPct =
    latestJob && latestJob.totalFiles > 0
      ? Math.min(100, Math.round((latestJob.processedFiles / latestJob.totalFiles) * 100))
      : 0;

  return (
    <div className="space-y-4">
      {/* Indexing Control & Status Card */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Database className="h-4 w-4 text-indigo-400" />
              <h2 className="text-sm font-semibold text-white">
                Semantic Vector Index ({repoFullName})
              </h2>
              {isReady && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 ring-1 ring-emerald-500/30">
                  <CheckCircle2 className="h-3 w-3" />
                  Ready · {indexStatus?.indexedChunksCount.toLocaleString()} chunks
                </span>
              )}
              {isIndexing && (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-medium text-indigo-300 ring-1 ring-indigo-500/30">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Indexing in background...
                </span>
              )}
              {indexStatus?.indexStatus === 'failed' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-medium text-rose-300 ring-1 ring-rose-500/30">
                  <AlertCircle className="h-3 w-3" />
                  Indexing Failed
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              {isReady
                ? `Indexed branch \`${indexStatus?.indexedBranch || activeBranch}\`${
                    indexStatus?.indexedCommitSha
                      ? ` (${indexStatus.indexedCommitSha.slice(0, 7)})`
                      : ''
                  } using Gemini embeddings and pgvector.`
                : 'Index source files and documentation into pgvector so Gemini can answer architecture questions with exact file & line citations.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleStartIndexing()}
            disabled={startingIndex || isIndexing}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {startingIndex || isIndexing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {isIndexing ? 'Indexing...' : 'Queuing...'}
              </>
            ) : isReady ? (
              <>
                <RefreshCw className="h-3.5 w-3.5" />
                Re-index ({activeBranch})
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                Index Repository ({activeBranch})
              </>
            )}
          </button>
        </div>

        {isIndexing && latestJob && (
          <div className="mt-4 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>
                Status: <strong className="text-slate-200">{latestJob.status}</strong>
                {latestJob.totalFiles > 0 &&
                  ` · ${latestJob.processedFiles} / ${latestJob.totalFiles} files`}
              </span>
              <span>{latestJob.totalChunks} chunks prepared</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                style={{ width: `${Math.max(progressPct, 8)}%` }}
              />
            </div>
          </div>
        )}

        {indexStatus?.indexStatus === 'failed' && indexStatus.indexError && (
          <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
            {indexStatus.indexError}
          </div>
        )}
      </div>

      {errorBanner && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorBanner}</span>
        </div>
      )}

      {/* Conversational RAG Workspace */}
      <div className="flex h-[600px] flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#0d1320]">
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/60 px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
            <Bot className="h-4 w-4 text-indigo-400" />
            <span>Codebase Assistant (RAG + Gemini)</span>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => void handleClearHistory()}
              disabled={clearing}
              className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1 text-[11px] text-slate-400 transition hover:border-slate-700 hover:text-slate-200 disabled:opacity-50"
            >
              <Trash2 className="h-3 w-3" />
              Clear thread
            </button>
          )}
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {loadingMessages ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-400">
              Loading Q&amp;A thread...
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <Sparkles className="h-9 w-9 text-indigo-400/70" />
              <h3 className="mt-3 text-sm font-semibold text-white">
                Ask anything about {repoFullName}
              </h3>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-400">
                {isReady
                  ? 'IssuePilot retrieves the most relevant code chunks from pgvector and grounds its explanation in real source paths and line numbers.'
                  : 'Click "Index Repository" above first to embed the codebase into pgvector.'}
              </p>

              <div className="mt-6 grid w-full max-w-2xl gap-2 sm:grid-cols-2">
                {SUGGESTED_QUESTIONS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={!isReady || asking}
                    onClick={() => void handleAsk(prompt)}
                    className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-left text-xs text-slate-300 transition hover:border-indigo-500/40 hover:bg-slate-900 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.role === 'assistant' && (
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400 ring-1 ring-indigo-500/30">
                    <Bot className="h-4 w-4" />
                  </div>
                )}

                <div
                  className={`max-w-3xl space-y-3 rounded-2xl px-4 py-3 text-sm ${
                    msg.role === 'user'
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-800 bg-slate-900/80 text-slate-200'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="whitespace-pre-wrap text-xs leading-relaxed sm:text-sm">
                      {msg.content}
                    </p>
                  ) : (
                    <div className="markdown-body text-xs sm:text-sm">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                    </div>
                  )}

                  {msg.role === 'assistant' && msg.citations.length > 0 && (
                    <div className="border-t border-slate-800 pt-2.5">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Referenced Code ({msg.citations.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.citations.map((citation, idx) => (
                          <button
                            key={`${citation.filePath}-${citation.startLine}-${idx}`}
                            type="button"
                            onClick={() => onOpenCitation(citation)}
                            title={
                              citation.symbolName
                                ? `${citation.symbolName} · Click to open lines ${citation.startLine}-${citation.endLine}`
                                : `Click to open lines ${citation.startLine}-${citation.endLine}`
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 py-1 font-mono text-[11px] text-indigo-300 transition hover:border-indigo-500 hover:bg-indigo-500/15 hover:text-white"
                          >
                            <FileCode2 className="h-3 w-3 shrink-0" />
                            <span>
                              {citation.filePath}:{citation.startLine}-{citation.endLine}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              {Math.round(citation.score * 100)}%
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {msg.role === 'user' && (
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-300">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            ))
          )}

          {asking && (
            <div className="flex items-center gap-3">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-2.5 text-xs text-slate-400">
                Retrieving relevant code chunks and generating grounded explanation...
              </div>
            </div>
          )}

          <div ref={threadEndRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAsk();
          }}
          className="border-t border-slate-800 bg-slate-900/70 p-3"
        >
          <div className="flex gap-2">
            <textarea
              rows={2}
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleAsk();
                }
              }}
              disabled={!isReady || asking}
              placeholder={
                isReady
                  ? 'Ask about architecture, data flows, endpoints, or how to extend a feature...'
                  : 'Index the repository above to unlock AI codebase Q&A...'
              }
              className="flex-1 resize-none rounded-xl border border-slate-800 bg-slate-950/90 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
            />
            <button
              type="submit"
              disabled={!isReady || asking || !questionInput.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Ask</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
