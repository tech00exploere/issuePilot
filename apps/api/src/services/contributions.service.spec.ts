import { describe, expect, it } from 'vitest';
import type {
  GitHubPullRequestPayload,
  GitHubPullRequestReviewPayload,
} from '../github/github.types';
import type {
  ContributionIssueItem,
  ContributionPullRequest,
} from '../types/models';
import {
  ContributionsService,
  derivePullRequestReviewStatus,
  mapPullRequestItem,
  parseRepoFullNameFromApiUrl,
} from './contributions.service';

describe('ContributionsService helpers', () => {
  const basePr: GitHubPullRequestPayload = {
    id: 5001,
    number: 42,
    title: 'fix: handle IPv6 addresses in SSH check',
    html_url: 'https://github.com/TwiN/gatus/pull/42',
    state: 'open',
    draft: false,
    user: { login: 'techexploere', avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4' },
    requested_reviewers: [],
    labels: [{ id: 1, name: 'bug', color: 'd73a4a', description: null }],
    head: { ref: 'fix/ipv6-ssh' },
    base: { ref: 'master', repo: { full_name: 'TwiN/gatus' } },
    comments: 1,
    review_comments: 2,
    commits: 1,
    additions: 14,
    deletions: 4,
    changed_files: 2,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-03T12:00:00Z',
    merged_at: null,
  };

  it('derives merged, closed, and draft PR statuses accurately', () => {
    expect(
      derivePullRequestReviewStatus(
        { ...basePr, state: 'closed', merged_at: '2026-12-03T14:00:00Z' },
        [],
      ),
    ).toBe('merged');

    expect(
      derivePullRequestReviewStatus({ ...basePr, state: 'closed' }, []),
    ).toBe('closed');

    expect(
      derivePullRequestReviewStatus({ ...basePr, draft: true }, []),
    ).toBe('draft');
  });

  it('prioritizes latest authoritative reviewer verdict and preserves approval after comment', () => {
    const reviews: GitHubPullRequestReviewPayload[] = [
      {
        id: 1,
        user: { login: 'alice' },
        state: 'CHANGES_REQUESTED',
        submitted_at: '2026-12-02T10:00:00Z',
      },
      {
        id: 2,
        user: { login: 'alice' },
        state: 'APPROVED',
        submitted_at: '2026-12-02T12:00:00Z',
      },
      {
        id: 3,
        user: { login: 'bob' },
        state: 'COMMENTED',
        submitted_at: '2026-12-02T13:00:00Z',
      },
    ];
    expect(derivePullRequestReviewStatus(basePr, reviews)).toBe('approved');

    const withBlock: GitHubPullRequestReviewPayload[] = [
      ...reviews,
      {
        id: 4,
        user: { login: 'carol' },
        state: 'CHANGES_REQUESTED',
        submitted_at: '2026-12-02T14:00:00Z',
      },
    ];
    expect(derivePullRequestReviewStatus(basePr, withBlock)).toBe('changes_requested');
  });

  it('detects review_required and commented states', () => {
    expect(
      derivePullRequestReviewStatus(
        { ...basePr, requested_reviewers: [{ login: 'maintainer' }] },
        [],
      ),
    ).toBe('review_required');

    expect(
      derivePullRequestReviewStatus(basePr, [
        {
          id: 9,
          user: { login: 'bob' },
          state: 'COMMENTED',
          submitted_at: '2026-12-02T13:00:00Z',
        },
      ]),
    ).toBe('commented');
  });

  it('extracts owner/repo from GitHub repository_url', () => {
    expect(
      parseRepoFullNameFromApiUrl('https://api.github.com/repos/TwiN/gatus'),
    ).toBe('TwiN/gatus');
    expect(
      parseRepoFullNameFromApiUrl('', 'https://github.com/flutter/flutter/issues/99'),
    ).toBe('flutter/flutter');
  });

  it('aggregates cross-repository contribution stats sorted by latest activity', () => {
    const service = new ContributionsService();
    const pr1 = mapPullRequestItem(basePr, 'TwiN/gatus', 'repo-1', [
      { id: 1, user: { login: 'maintainer' }, state: 'APPROVED', submitted_at: '2026-12-03T11:00:00Z' },
    ]);
    const pr2: ContributionPullRequest = {
      ...pr1,
      id: 5002,
      number: 77,
      repoFullName: 'vercel/next.js',
      repositoryId: null,
      state: 'closed',
      merged: true,
      reviewStatus: 'merged',
      updatedAt: '2026-12-04T09:00:00Z',
      mergedAt: '2026-12-04T09:00:00Z',
    };
    const issue: ContributionIssueItem = {
      id: 'twin/gatus#101',
      repoFullName: 'TwiN/gatus',
      repositoryId: 'repo-1',
      issueNumber: 101,
      title: 'Fix IPv6 host parsing',
      htmlUrl: 'https://github.com/TwiN/gatus/issues/101',
      state: 'open',
      source: 'both',
      trackingId: 'track-1',
      trackingStatus: 'working_on',
      notes: 'Investigating net.SplitHostPort usage',
      linkedPrNumber: 42,
      linkedPrUrl: 'https://github.com/TwiN/gatus/pull/42',
      labels: [],
      commentsCount: 2,
      updatedAt: '2026-12-03T10:00:00Z',
    };

    const stats = service.aggregateRepositoryStats(
      [issue],
      [pr1, pr2],
      new Map([['twin/gatus', 'repo-1']]),
    );

    expect(stats).toHaveLength(2);
    expect(stats[0].repoFullName).toBe('vercel/next.js');
    expect(stats[0].mergedPrsCount).toBe(1);
    expect(stats[1].repoFullName).toBe('TwiN/gatus');
    expect(stats[1].assignedIssuesCount).toBe(1);
    expect(stats[1].trackedIssuesCount).toBe(1);
    expect(stats[1].openPrsCount).toBe(1);
    expect(stats[1].approvedCount).toBe(1);
  });
});
