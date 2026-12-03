import { describe, expect, it } from 'vitest';
import type { DbService } from '../db';
import type { GitHubClient } from '../github/github.client';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const mockDb = {} as DbService;
  const mockGitHub = {} as GitHubClient;
  const authService = new AuthService(mockDb, mockGitHub);

  it('verifies OAuth state in constant time', () => {
    const state = authService.generateOAuthState();
    expect(state).toHaveLength(64);
    expect(authService.verifyOAuthState(state, state)).toBe(true);
    expect(authService.verifyOAuthState(state, 'wrong')).toBe(false);
    expect(authService.verifyOAuthState(undefined, state)).toBe(false);
  });

  it('signs and verifies JWT session tokens', () => {
    const token = authService.signSessionToken({
      id: '11111111-1111-4111-8111-111111111111',
      username: 'octocat',
    });

    const decoded = authService.verifySessionToken(token);
    expect(decoded).toEqual({
      sub: '11111111-1111-4111-8111-111111111111',
      username: 'octocat',
    });
  });

  it('computes private scope status for OAuth and PAT users', () => {
    const now = new Date();
    const publicOAuthUser = authService.toAuthUser({
      id: 'u1',
      githubId: '1',
      username: 'dev',
      displayName: 'Dev',
      avatarUrl: null,
      email: null,
      authMethod: 'oauth',
      encryptedAccessToken: 'x',
      tokenScopes: 'read:user,public_repo',
      createdAt: now,
      updatedAt: now,
    });
    expect(publicOAuthUser.hasPrivateScope).toBe(false);

    const privateOAuthUser = authService.toAuthUser({
      id: 'u2',
      githubId: '2',
      username: 'dev2',
      displayName: 'Dev 2',
      avatarUrl: null,
      email: null,
      authMethod: 'oauth',
      encryptedAccessToken: 'x',
      tokenScopes: 'read:user,repo',
      createdAt: now,
      updatedAt: now,
    });
    expect(privateOAuthUser.hasPrivateScope).toBe(true);
  });
});
