import type { RepoTreeEntry } from '@issuepilot/shared';
import { describe, expect, it } from 'vitest';
import { buildFileTree, filterFileTree, formatFileSize } from './file-tree';

describe('file-tree helpers', () => {
  const entries: RepoTreeEntry[] = [
    { path: 'README.md', name: 'README.md', type: 'blob', sha: '1', size: 128 },
    { path: 'src/index.ts', name: 'index.ts', type: 'blob', sha: '2', size: 256 },
    { path: 'src/auth/login.ts', name: 'login.ts', type: 'blob', sha: '3', size: 512 },
    { path: 'apps', name: 'apps', type: 'tree', sha: '4', size: null },
    { path: 'apps/web.ts', name: 'web.ts', type: 'blob', sha: '5', size: 64 },
  ];

  it('builds a sorted tree with folders before files', () => {
    const tree = buildFileTree(entries);
    expect(tree.map((n) => `${n.type}:${n.name}`)).toEqual([
      'tree:apps',
      'tree:src',
      'blob:README.md',
    ]);

    const srcNode = tree.find((n) => n.name === 'src');
    expect(srcNode?.children.map((n) => `${n.type}:${n.name}`)).toEqual([
      'tree:auth',
      'blob:index.ts',
    ]);
  });

  it('filters files and retains parent folder paths', () => {
    const tree = buildFileTree(entries);
    const filtered = filterFileTree(tree, 'login');
    expect(filtered).toHaveLength(1);
    expect(filtered[0].name).toBe('src');
    expect(filtered[0].children[0].name).toBe('auth');
    expect(filtered[0].children[0].children[0].path).toBe('src/auth/login.ts');
  });

  it('formats byte sizes cleanly', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(1024 * 1024 * 2.5)).toBe('2.50 MB');
  });
});
