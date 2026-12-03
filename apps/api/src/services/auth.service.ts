import * as crypto from 'crypto';
import { eq } from 'drizzle-orm';
import * as jwt from 'jsonwebtoken';
import { decryptSecret, encryptSecret } from '../common/crypto';
import {
  BadRequestError,
  NotFoundError,
  UnauthorizedError,
} from '../common/errors';
import {
  getAllowedOAuthRedirectPrefixes,
  getEnv,
  isGitHubOAuthConfigured,
} from '../config/env';
import { getDb } from '../db';
import { type UserRow, users } from '../db/schema';
import { githubClient } from '../github/github.client';
import type { AuthConfig, AuthMethod, AuthUser } from '../types/models';

interface JwtSessionPayload {
  sub: string;
  username: string;
}

interface OAuthStatePayload {
  kind: 'github_oauth_state';
  nonce: string;
  redirectUri: string;
}

export class AuthService {
  getAuthConfig(): AuthConfig {
    const env = getEnv();
    return {
      oauthConfigured: isGitHubOAuthConfigured(env),
      patEnabled: true,
      mobileRedirectScheme: env.MOBILE_REDIRECT_SCHEME,
    };
  }

  getDefaultMobileRedirectUri(): string {
    const env = getEnv();
    return `${env.MOBILE_REDIRECT_SCHEME}://auth/callback`;
  }

  validateOAuthRedirectUri(rawRedirectUri?: string): string {
    const target = rawRedirectUri?.trim() || this.getDefaultMobileRedirectUri();
    const allowedPrefixes = getAllowedOAuthRedirectPrefixes();
    if (!allowedPrefixes.some((prefix) => target.startsWith(prefix))) {
      throw new BadRequestError('Disallowed OAuth redirect_uri.');
    }
    return target;
  }

  signOAuthState(redirectUri: string): string {
    const env = getEnv();
    const safeRedirect = this.validateOAuthRedirectUri(redirectUri);
    const payload: OAuthStatePayload = {
      kind: 'github_oauth_state',
      nonce: crypto.randomBytes(16).toString('hex'),
      redirectUri: safeRedirect,
    };
    return jwt.sign(payload, env.JWT_SECRET, { expiresIn: '10m' });
  }

  verifyOAuthState(stateToken: string | undefined): { redirectUri: string } {
    if (!stateToken) {
      throw new UnauthorizedError('Missing OAuth state token.');
    }

    const env = getEnv();
    try {
      const decoded = jwt.verify(stateToken, env.JWT_SECRET) as Partial<OAuthStatePayload>;
      if (decoded.kind !== 'github_oauth_state' || typeof decoded.redirectUri !== 'string') {
        throw new UnauthorizedError('Invalid OAuth state token.');
      }
      const redirectUri = this.validateOAuthRedirectUri(decoded.redirectUri);
      return { redirectUri };
    } catch {
      throw new UnauthorizedError('Expired or invalid OAuth state token.');
    }
  }

  buildGitHubOAuthUrl(state: string, includePrivate: boolean): string {
    const env = getEnv();
    if (!isGitHubOAuthConfigured(env)) {
      throw new BadRequestError('GitHub OAuth is not configured on the server.');
    }

    const scopes = includePrivate
      ? 'read:user user:email repo'
      : 'read:user user:email public_repo';

    const params = new URLSearchParams({
      client_id: env.GITHUB_CLIENT_ID,
      redirect_uri: env.GITHUB_CALLBACK_URL,
      scope: scopes,
      state,
    });

    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  async completeGitHubOAuth(code: string): Promise<{ user: AuthUser; sessionToken: string }> {
    const { accessToken, scope } = await githubClient.exchangeOAuthCode(code);
    const scopes = scope
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    return this.upsertUserWithToken(accessToken, 'oauth', scopes);
  }

  async authenticateWithPat(rawToken: string): Promise<{ user: AuthUser; sessionToken: string }> {
    const token = rawToken.trim();
    if (token.length < 10) {
      throw new BadRequestError('Personal Access Token appears invalid.');
    }
    return this.upsertUserWithToken(token, 'pat');
  }

  private async upsertUserWithToken(
    accessToken: string,
    authMethod: AuthMethod,
    explicitScopes?: string[],
  ): Promise<{ user: AuthUser; sessionToken: string }> {
    const env = getEnv();
    const { profile, scopes: headerScopes, primaryEmail } =
      await githubClient.getAuthenticatedUser(accessToken);

    const effectiveScopes =
      explicitScopes && explicitScopes.length > 0 ? explicitScopes : headerScopes;
    const encryptedAccessToken = encryptSecret(accessToken, env.TOKEN_ENCRYPTION_KEY);
    const githubId = String(profile.id);
    const now = new Date();

    const [saved] = await getDb()
      .insert(users)
      .values({
        githubId,
        username: profile.login,
        displayName: profile.name ?? null,
        avatarUrl: profile.avatar_url ?? null,
        email: primaryEmail,
        authMethod,
        encryptedAccessToken,
        tokenScopes: effectiveScopes.join(','),
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: users.githubId,
        set: {
          username: profile.login,
          displayName: profile.name ?? null,
          avatarUrl: profile.avatar_url ?? null,
          email: primaryEmail,
          authMethod,
          encryptedAccessToken,
          tokenScopes: effectiveScopes.join(','),
          updatedAt: now,
        },
      })
      .returning();

    const user = this.toAuthUser(saved);
    const sessionToken = this.signSessionToken(saved);
    return { user, sessionToken };
  }

  signSessionToken(user: Pick<UserRow, 'id' | 'username'>): string {
    const env = getEnv();
    const payload: JwtSessionPayload = {
      sub: user.id,
      username: user.username,
    };
    return jwt.sign(payload, env.JWT_SECRET, { expiresIn: '7d' });
  }

  verifySessionToken(token: string): JwtSessionPayload {
    const env = getEnv();
    try {
      const decoded = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload;
      if (!decoded || typeof decoded.sub !== 'string' || typeof decoded.username !== 'string') {
        throw new UnauthorizedError('Invalid session payload.');
      }
      return { sub: decoded.sub, username: decoded.username };
    } catch {
      throw new UnauthorizedError('Session expired or invalid.');
    }
  }

  async getUserById(userId: string): Promise<AuthUser> {
    const [row] = await getDb()
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!row) {
      throw new NotFoundError('User account no longer exists.');
    }
    return this.toAuthUser(row);
  }

  async getDecryptedTokenForUser(userId: string): Promise<string> {
    const env = getEnv();
    const [row] = await getDb()
      .select({ encryptedAccessToken: users.encryptedAccessToken })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!row) {
      throw new UnauthorizedError('User session is no longer valid.');
    }
    return decryptSecret(row.encryptedAccessToken, env.TOKEN_ENCRYPTION_KEY);
  }

  toAuthUser(row: UserRow): AuthUser {
    const scopes = row.tokenScopes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const hasPrivateScope =
      scopes.includes('repo') || (row.authMethod === 'pat' && scopes.length === 0);

    return {
      id: row.id,
      githubId: row.githubId,
      username: row.username,
      displayName: row.displayName,
      avatarUrl: row.avatarUrl,
      email: row.email,
      authMethod: row.authMethod,
      hasPrivateScope,
      createdAt: row.createdAt.toISOString(),
    };
  }
}

export const authService = new AuthService();
