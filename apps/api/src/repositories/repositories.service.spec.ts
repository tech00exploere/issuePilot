import type { RepoTreeEntry } from '@issuepilot/shared';
import { describe, expect, it } from 'vitest';
import { computeLanguageStats, detectKeyFiles } from './repositories.service';

describe('Repositories helpers', () => {
  it('computes sorted language percentages', () => {
    const stats = computeLanguageStats({
      TypeScript: 7500,
      Dockerfile: 500,
      Python: 2000,
    });

    expect(stats).toEqual([
      { language: 'TypeScript', bytes: 7500, percentage: 75 },
      { language: 'Python', bytes: 2000, percentage: 20 },
      { language: 'Dockerfile', bytes: 500, percentage: 5 },
    ]);
  });

  it('detects prioritized onboarding and entrypoint files', () => {
    const entries: RepoTreeEntry[] = [
      { path: 'src', name: 'src', type: 'tree', sha: '1', size: null },
      { path: 'src/main.ts', name: 'main.ts', type: 'blob', sha: '2', size: 120 },
      { path: 'README.md', name: 'README.md', type: 'blob', sha: '3', size: 420 },
      { path: 'package.json', name: 'package.json', type: 'blob', sha: '4', size: 300 },
      { path: 'CONTRIBUTING.md', name: 'CONTRIBUTING.md', type: 'blob', sha: '5', size: 220 },
      { path: '.github/workflows/ci.yml', name: 'ci.yml', type: 'blob', sha: '6', size: 180 },
    ];

    expect(detectKeyFiles(entries)).toEqual([
      'README.md',
      'CONTRIBUTING.md',
      'package.json',
      'src/main.ts',
      '.github/workflows/ci.yml',
    ]);
  });
});
