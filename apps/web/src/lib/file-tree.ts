import type { RepoTreeEntry } from '@issuepilot/shared';

export interface FileTreeNode {
  path: string;
  name: string;
  type: 'blob' | 'tree';
  size: number | null;
  children: FileTreeNode[];
}

const LANGUAGE_COLORS: Record<string, string> = {
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Python: '#3572a5',
  Go: '#00add8',
  Rust: '#dea584',
  Java: '#b07219',
  'C++': '#f34b7d',
  C: '#555555',
  'C#': '#178600',
  Ruby: '#701516',
  PHP: '#4f5d95',
  Swift: '#f05138',
  Kotlin: '#a97bff',
  Dart: '#00b4ab',
  HTML: '#e34c26',
  CSS: '#563d7c',
  SCSS: '#c6538c',
  Shell: '#89e051',
  Dockerfile: '#384d54',
  Svelte: '#ff3e00',
  Vue: '#41b883',
};

export function getLanguageColor(language: string | null | undefined): string {
  if (!language) return '#64748b';
  return LANGUAGE_COLORS[language] ?? '#6366f1';
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function sortTreeNodes(nodes: FileTreeNode[]): FileTreeNode[] {
  return nodes
    .sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === 'tree' ? -1 : 1;
      }
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    })
    .map((node) =>
      node.type === 'tree'
        ? { ...node, children: sortTreeNodes(node.children) }
        : node,
    );
}

/**
 * Converts a flat list of Git tree entries into a sorted hierarchical directory tree.
 */
export function buildFileTree(entries: RepoTreeEntry[]): FileTreeNode[] {
  const roots: FileTreeNode[] = [];
  const nodeMap = new Map<string, FileTreeNode>();

  const ensureFolder = (folderPath: string): FileTreeNode => {
    const existing = nodeMap.get(folderPath);
    if (existing) return existing;

    const segments = folderPath.split('/');
    const name = segments[segments.length - 1];
    const folderNode: FileTreeNode = {
      path: folderPath,
      name,
      type: 'tree',
      size: null,
      children: [],
    };
    nodeMap.set(folderPath, folderNode);

    if (segments.length === 1) {
      roots.push(folderNode);
    } else {
      const parentPath = segments.slice(0, -1).join('/');
      const parent = ensureFolder(parentPath);
      parent.children.push(folderNode);
    }
    return folderNode;
  };

  for (const entry of entries) {
    if (entry.type === 'tree') {
      ensureFolder(entry.path);
      continue;
    }

    if (nodeMap.has(entry.path)) continue;

    const fileNode: FileTreeNode = {
      path: entry.path,
      name: entry.name,
      type: 'blob',
      size: entry.size,
      children: [],
    };
    nodeMap.set(entry.path, fileNode);

    const lastSlash = entry.path.lastIndexOf('/');
    if (lastSlash === -1) {
      roots.push(fileNode);
    } else {
      const parentPath = entry.path.slice(0, lastSlash);
      const parent = ensureFolder(parentPath);
      parent.children.push(fileNode);
    }
  }

  return sortTreeNodes(roots);
}

/**
 * Filters a tree by matching file or folder paths case-insensitively while preserving ancestor folders.
 */
export function filterFileTree(nodes: FileTreeNode[], query: string): FileTreeNode[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return nodes;
  }

  const filtered: FileTreeNode[] = [];
  for (const node of nodes) {
    if (node.type === 'blob') {
      if (node.path.toLowerCase().includes(normalized)) {
        filtered.push(node);
      }
      continue;
    }

    const matchingChildren = filterFileTree(node.children, normalized);
    if (matchingChildren.length > 0 || node.path.toLowerCase().includes(normalized)) {
      filtered.push({
        ...node,
        children: matchingChildren.length > 0 ? matchingChildren : node.children,
      });
    }
  }
  return filtered;
}
