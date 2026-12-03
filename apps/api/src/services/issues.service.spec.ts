import { describe, expect, it } from 'vitest';
import type { GitHubIssuePayload } from '../github/github.types';
import { IssuesService, classifyIssueHeuristic } from './issues.service';

describe('IssuesService', () => {
  const baseIssue: GitHubIssuePayload = {
    number: 101,
    title: 'Fix IPv6 host parsing in SSH target',
    body: 'When passing [::1]:2222 as target, port splitting breaks because of multiple colons.',
    state: 'open',
    html_url: 'https://github.com/TwiN/gatus/issues/101',
    comments: 2,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-02T10:00:00Z',
    user: { login: 'contributor', avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4' },
    assignees: [],
    labels: [{ name: 'good first issue', color: '7057ff', description: null }],
  };

  it('classifies unassigned good-first-issue items as beginner friendly', () => {
    const result = classifyIssueHeuristic(baseIssue);
    expect(result.difficultyHint).toBe('beginner');
    expect(result.beginnerScore).toBeGreaterThanOrEqual(80);
  });

  it('penalizes assigned breaking/architecture issues', () => {
    const complex = classifyIssueHeuristic({
      ...baseIssue,
      comments: 28,
      assignees: [{ login: 'maintainer' }],
      labels: [{ name: 'breaking change', color: 'd73a4a', description: null }],
    });
    expect(complex.difficultyHint).toBe('advanced');
    expect(complex.beginnerScore).toBeLessThan(40);
  });

  it('maps GitHub issue payloads and preserves cached AI difficulty', () => {
    const service = new IssuesService();
    const mapped = service.mapIssueItem(baseIssue, 'intermediate');
    expect(mapped.hasAiAnalysis).toBe(true);
    expect(mapped.difficultyHint).toBe('intermediate');
    expect(mapped.isAssigned).toBe(false);
  });
});
