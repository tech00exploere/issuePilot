import { describe, expect, it } from 'vitest';
import { BadRequestError, UnauthorizedError } from '../common/errors';
import { AuthService } from './auth.service';

describe('AuthService (Express)', () => {
  const authService = new AuthService();

  it('signs and verifies mobile OAuth state with redirect_uri allowlist', () => {
    const state = authService.signOAuthState('issuepilot://auth/callback');
    expect(authService.verifyOAuthState(state)).toEqual({
      redirectUri: 'issuepilot://auth/callback',
    });

    expect(() => authService.signOAuthState('https://evil.example.com/steal')).toThrow(
      BadRequestError,
    );
    expect(() => authService.verifyOAuthState('invalid.token')).toThrow(UnauthorizedError);
  });

  it('signs and verifies JWT session tokens', () => {
    const token = authService.signSessionToken({
      id: '11111111-1111-4111-8111-111111111111',
      username: 'techexploere',
    });

    const decoded = authService.verifySessionToken(token);
    expect(decoded).toEqual({
      sub: '11111111-1111-4111-8111-111111111111',
      username: 'techexploere',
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

    const patUser = authService.toAuthUser({
      id: 'u2',
      githubId: '2',
      username: 'dev2',
      displayName: 'Dev 2',
      avatarUrl: null,
      email: null,
      authMethod: 'pat',
      encryptedAccessToken: 'x',
      tokenScopes: '',
      createdAt: now,
      updatedAt: now,
    });
    expect(patUser.hasPrivateScope).toBe(true);
  });
});
