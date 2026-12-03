'use client';

import type { RepoFileContent } from '@issuepilot/shared';
import { Check, Copy, ExternalLink, FileCode2, FileText } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { formatFileSize } from '@/lib/file-tree';

export interface HighlightLineRange {
  startLine: number;
  endLine: number;
}

interface CodeViewerProps {
  file: RepoFileContent | null;
  loading: boolean;
  error: string | null;
  highlightRange?: HighlightLineRange | null;
}

export function CodeViewer({ file, loading, error, highlightRange }: CodeViewerProps) {
  const [copied, setCopied] = useState(false);
  const [rawMarkdown, setRawMarkdown] = useState(false);
  const highlightedRowRef = useRef<HTMLTableRowElement | null>(null);

  useEffect(() => {
    if (highlightRange && file && /\.(md|mdx)$/i.test(file.name)) {
      setRawMarkdown(true);
    }
  }, [file, highlightRange]);

  useEffect(() => {
    if (highlightRange && highlightedRowRef.current) {
      highlightedRowRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [file?.path, highlightRange]);

  const handleCopy = async () => {
    if (!file?.content) return;
    await navigator.clipboard.writeText(file.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (loading) {
    return (
      <div className="flex h-full min-h-[420px] items-center justify-center rounded-xl border border-slate-800 bg-[#0d1320]">
        <div className="flex items-center gap-2.5 text-sm text-slate-400">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent" />
          Loading file contents...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full min-h-[420px] items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/5 p-6 text-center">
        <div>
          <p className="text-sm font-medium text-rose-300">Unable to load file</p>
          <p className="mt-1 text-xs text-rose-200/80">{error}</p>
        </div>
      </div>
    );
  }

  if (!file) {
    return (
      <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-xl border border-slate-800 bg-[#0d1320] p-8 text-center">
        <FileCode2 className="h-10 w-10 text-slate-600" />
        <p className="mt-3 text-sm font-medium text-slate-300">Select a file from the explorer</p>
        <p className="mt-1 text-xs text-slate-500">
          Browse folders on the left or click a key starting file above to inspect its source.
        </p>
      </div>
    );
  }

  const isMarkdown = /\.(md|mdx)$/i.test(file.name);
  const lines = file.content ? file.content.split('\n') : [];

  return (
    <div className="flex h-full min-h-[540px] flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0d1320]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/60 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="h-4 w-4 shrink-0 text-indigo-400" />
          <span className="truncate font-mono text-xs font-medium text-slate-200">
            {file.path}
          </span>
          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            {formatFileSize(file.size)}
          </span>
          {file.content !== null && (
            <span className="hidden rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 sm:inline">
              {lines.length} lines
            </span>
          )}
          {highlightRange && (
            <span className="rounded bg-indigo-500/20 px-2 py-0.5 font-mono text-[10px] text-indigo-300 ring-1 ring-indigo-500/30">
              Cited L{highlightRange.startLine}–{highlightRange.endLine}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isMarkdown && file.content !== null && (
            <button
              type="button"
              onClick={() => setRawMarkdown((prev) => !prev)}
              className="rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:bg-slate-700 hover:text-white"
            >
              {rawMarkdown ? 'Rendered' : 'Raw'}
            </button>
          )}

          {file.content !== null && (
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:bg-slate-700 hover:text-white"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </button>
          )}

          <a
            href={file.htmlUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:bg-slate-700 hover:text-white"
          >
            GitHub
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {file.isTooLarge ? (
          <div className="flex h-full min-h-[320px] flex-col items-center justify-center p-8 text-center">
            <p className="text-sm font-medium text-slate-200">
              File exceeds inline viewer limit ({formatFileSize(file.size)})
            </p>
            <p className="mt-1 text-xs text-slate-400">
              View the full file directly on GitHub.
            </p>
            <a
              href={file.htmlUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Open on GitHub
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        ) : file.isBinary || file.content === null ? (
          <div className="flex h-full min-h-[320px] flex-col items-center justify-center p-8 text-center">
            <p className="text-sm font-medium text-slate-200">Binary file preview unavailable</p>
            <p className="mt-1 text-xs text-slate-400">
              This file is binary ({formatFileSize(file.size)}) and cannot be displayed as text.
            </p>
          </div>
        ) : isMarkdown && !rawMarkdown ? (
          <div className="markdown-body p-6">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{file.content}</ReactMarkdown>
          </div>
        ) : (
          <table className="w-full border-collapse font-mono text-xs leading-6">
            <tbody>
              {lines.map((line, index) => {
                const lineNum = index + 1;
                const isHighlighted =
                  highlightRange !== undefined &&
                  highlightRange !== null &&
                  lineNum >= highlightRange.startLine &&
                  lineNum <= highlightRange.endLine;

                return (
                  <tr
                    key={index}
                    ref={
                      highlightRange && lineNum === highlightRange.startLine
                        ? highlightedRowRef
                        : undefined
                    }
                    className={
                      isHighlighted
                        ? 'bg-indigo-500/15 hover:bg-indigo-500/20'
                        : 'hover:bg-slate-800/30'
                    }
                  >
                    <td
                      className={`w-12 select-none border-r px-3 text-right ${
                        isHighlighted
                          ? 'border-indigo-400/50 bg-indigo-500/20 text-indigo-300'
                          : 'border-slate-800/80 text-slate-600'
                      }`}
                    >
                      {lineNum}
                    </td>
                    <td className="whitespace-pre px-4 text-slate-200">{line || ' '}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
