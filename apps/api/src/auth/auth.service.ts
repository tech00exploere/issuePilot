import type { AuthConfig, AuthMethod, AuthUser } from '@issuepilot/shared';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { eq } from 'drizzle-orm';
import * as jwt from 'jsonwebtoken';
import { decryptSecret, encryptSecret } from '../common/crypto';
import { getEnv, isGitHubOAuthConfigured } from '../config/env';
import { DbService } from '../db';
import { type UserRow, users } from '../db/schema';
import { GitHubClient } from '../github/github.client';

interface JwtSessionPayload {
  sub: string;
  username: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly dbService: DbService,
    private readonly githubClient: GitHubClient,
  ) {}

  getAuthConfig(): AuthConfig {
    return {
      oauthConfigured: isGitHubOAuthConfigured(),
      patEnabled: true,
    };
  }

  generateOAuthState(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  verifyOAuthState(expected: string | undefined, actual: string | undefined): boolean {
    if (!expected || !actual) {
      return false;
    }
    const expectedBuf = Buffer.from(expected, 'utf8');
    const actualBuf = Buffer.from(actual, 'utf8');
    if (expectedBuf.length !== actualBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  }

  buildGitHubOAuthUrl(state: string, includePrivate: boolean): string {
    const env = getEnv();
    if (!isGitHubOAuthConfigured(env)) {
      throw new BadRequestException('GitHub OAuth is not configured on the server.');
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
    const { accessToken, scope } = await this.githubClient.exchangeOAuthCode(code);
    const scopes = scope
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    return this.upsertUserWithToken(accessToken, 'oauth', scopes);
  }

  async authenticateWithPat(rawToken: string): Promise<{ user: AuthUser; sessionToken: string }> {
    const token = rawToken.trim();
    if (token.length < 10) {
      throw new BadRequestException('Personal Access Token appears invalid.');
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
      await this.githubClient.getAuthenticatedUser(accessToken);

    const effectiveScopes =
      explicitScopes && explicitScopes.length > 0 ? explicitScopes : headerScopes;
    const encryptedAccessToken = encryptSecret(accessToken, env.TOKEN_ENCRYPTION_KEY);
    const githubId = String(profile.id);
    const now = new Date();

    const [saved] = await this.dbService.db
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
        throw new UnauthorizedException('Invalid session payload.');
      }
      return { sub: decoded.sub, username: decoded.username };
    } catch {
      throw new UnauthorizedException('Session expired or invalid.');
    }
  }

  async getUserById(userId: string): Promise<AuthUser> {
    const [row] = await this.dbService.db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!row) {
      throw new NotFoundException('User account no longer exists.');
    }
    return this.toAuthUser(row);
  }

  async getDecryptedTokenForUser(userId: string): Promise<string> {
    const env = getEnv();
    const [row] = await this.dbService.db
      .select({ encryptedAccessToken: users.encryptedAccessToken })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!row) {
      throw new UnauthorizedException('User session is no longer valid.');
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
