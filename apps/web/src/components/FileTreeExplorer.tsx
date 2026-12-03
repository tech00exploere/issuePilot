'use client';

import type { RepoTreeEntry } from '@issuepilot/shared';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  FileCode2,
  Folder,
  FolderOpen,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  type FileTreeNode,
  buildFileTree,
  filterFileTree,
  formatFileSize,
} from '@/lib/file-tree';

interface FileTreeExplorerProps {
  entries: RepoTreeEntry[];
  truncated: boolean;
  selectedPath: string | null;
  loading: boolean;
  onSelectFile: (path: string) => void;
  onExpandTruncatedFolder?: (path: string) => Promise<RepoTreeEntry[]>;
}

export function FileTreeExplorer({
  entries,
  truncated,
  selectedPath,
  loading,
  onSelectFile,
  onExpandTruncatedFolder,
}: FileTreeExplorerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() => new Set());
  const [lazyChildrenMap, setLazyChildrenMap] = useState<Map<string, FileTreeNode[]>>(
    () => new Map(),
  );
  const [loadingFolder, setLoadingFolder] = useState<string | null>(null);

  const rootTree = useMemo(() => buildFileTree(entries), [entries]);
  const visibleTree = useMemo(
    () => filterFileTree(rootTree, searchQuery),
    [rootTree, searchQuery],
  );

  const isSearching = searchQuery.trim().length > 0;

  const toggleFolder = async (node: FileTreeNode) => {
    const next = new Set(expandedPaths);
    if (next.has(node.path)) {
      next.delete(node.path);
      setExpandedPaths(next);
      return;
    }

    next.add(node.path);
    setExpandedPaths(next);

    if (
      truncated &&
      node.children.length === 0 &&
      !lazyChildrenMap.has(node.path) &&
      onExpandTruncatedFolder
    ) {
      setLoadingFolder(node.path);
      try {
        const fetched = await onExpandTruncatedFolder(node.path);
        const childNodes = fetched
          .map<FileTreeNode>((item) => ({
            path: item.path,
            name: item.name,
            type: item.type,
            size: item.size,
            children: [],
          }))
          .sort((a, b) => {
            if (a.type !== b.type) return a.type === 'tree' ? -1 : 1;
            return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
          });

        setLazyChildrenMap((prev) => {
          const updated = new Map(prev);
          updated.set(node.path, childNodes);
          return updated;
        });
      } finally {
        setLoadingFolder(null);
      }
    }
  };

  const renderNodes = (nodes: FileTreeNode[], depth: number) =>
    nodes.map((node) => {
      const paddingLeft = 10 + depth * 14;
      if (node.type === 'tree') {
        const isOpen = isSearching || expandedPaths.has(node.path);
        const children =
          node.children.length > 0 ? node.children : lazyChildrenMap.get(node.path) ?? [];

        return (
          <div key={node.path}>
            <button
              type="button"
              onClick={() => void toggleFolder(node)}
              style={{ paddingLeft }}
              className="flex w-full items-center gap-1.5 py-1.5 pr-2 text-left text-xs text-slate-300 transition hover:bg-slate-800/70 hover:text-white"
            >
              {isOpen ? (
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              )}
              {isOpen ? (
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
              ) : (
                <Folder className="h-3.5 w-3.5 shrink-0 text-indigo-400/80" />
              )}
              <span className="truncate font-medium">{node.name}</span>
              {loadingFolder === node.path && (
                <span className="ml-auto text-[10px] text-slate-500">...</span>
              )}
            </button>
            {isOpen && children.length > 0 && <div>{renderNodes(children, depth + 1)}</div>}
          </div>
        );
      }

      const isSelected = selectedPath === node.path;
      return (
        <button
          key={node.path}
          type="button"
          onClick={() => onSelectFile(node.path)}
          style={{ paddingLeft: paddingLeft + 18 }}
          className={`flex w-full items-center justify-between gap-2 py-1.5 pr-3 text-left text-xs transition ${
            isSelected
              ? 'bg-indigo-500/20 text-indigo-200 ring-1 ring-inset ring-indigo-500/30'
              : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
          }`}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <FileCode2
              className={`h-3.5 w-3.5 shrink-0 ${
                isSelected ? 'text-indigo-400' : 'text-slate-500'
              }`}
            />
            <span className="truncate">{node.name}</span>
          </span>
          {node.size !== null && (
            <span className="shrink-0 font-mono text-[10px] text-slate-500">
              {formatFileSize(node.size)}
            </span>
          )}
        </button>
      );
    });

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0d1320]">
      <div className="border-b border-slate-800 p-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter files..."
            className="w-full rounded-lg border border-slate-800 bg-slate-950/80 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        {truncated && (
          <div className="mt-2 flex items-start gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>Large repository: GitHub truncated the full tree; folders load on demand.</span>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto py-1">
        {loading ? (
          <div className="p-6 text-center text-xs text-slate-400">Loading repository tree...</div>
        ) : visibleTree.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            {isSearching ? 'No matching files found.' : 'This repository tree is empty.'}
          </div>
        ) : (
          renderNodes(visibleTree, 0)
        )}
      </div>
    </div>
  );
}
