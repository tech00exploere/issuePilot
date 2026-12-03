import { describe, expect, it } from 'vitest';
import type { RepoTreeEntry } from '../types/models';
import { computeLanguageStats, detectKeyFiles } from './repositories.service';

describe('Repositories helpers (Express)', () => {
  it('computes sorted language percentages', () => {
    const stats = computeLanguageStats({
      Dart: 7500,
      TypeScript: 2000,
      Dockerfile: 500,
    });

    expect(stats).toEqual([
      { language: 'Dart', bytes: 7500, percentage: 75 },
      { language: 'TypeScript', bytes: 2000, percentage: 20 },
      { language: 'Dockerfile', bytes: 500, percentage: 5 },
    ]);
  });

  it('detects prioritized onboarding and mobile/backend entrypoint files', () => {
    const entries: RepoTreeEntry[] = [
      { path: 'lib', name: 'lib', type: 'tree', sha: '1', size: null },
      { path: 'lib/main.dart', name: 'main.dart', type: 'blob', sha: '2', size: 120 },
      { path: 'README.md', name: 'README.md', type: 'blob', sha: '3', size: 420 },
      { path: 'pubspec.yaml', name: 'pubspec.yaml', type: 'blob', sha: '4', size: 300 },
      { path: '.github/workflows/ci.yml', name: 'ci.yml', type: 'blob', sha: '6', size: 180 },
    ];

    expect(detectKeyFiles(entries)).toEqual([
      'README.md',
      'pubspec.yaml',
      'lib/main.dart',
      '.github/workflows/ci.yml',
    ]);
  });
});
