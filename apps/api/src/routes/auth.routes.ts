import { Router } from 'express';
import { z } from 'zod';
import { BadRequestError, asyncHandler } from '../common/errors';
import { getEnv, isGitHubOAuthConfigured } from '../config/env';
import {
  SESSION_COOKIE_NAME,
  getAuthenticatedUser,
  requireAuth,
} from '../middleware/auth.middleware';
import { authService } from '../services/auth.service';

const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const patSchema = z.object({
  token: z.string().trim().min(10, 'Please enter a valid GitHub Personal Access Token.'),
});

function appendQueryParam(baseUrl: string, key: string, value: string): string {
  const separator = baseUrl.includes('?') ? '&' : '?';
  return `${baseUrl}${separator}${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
}

export const authRouter = Router();

authRouter.get('/config', (_req, res) => {
  res.json(authService.getAuthConfig());
});

authRouter.get(
  '/github',
  asyncHandler(async (req, res) => {
    const rawRedirect =
      typeof req.query.redirect_uri === 'string' ? req.query.redirect_uri : undefined;
    const redirectUri = authService.validateOAuthRedirectUri(rawRedirect);

    if (!isGitHubOAuthConfigured()) {
      res.redirect(appendQueryParam(redirectUri, 'error', 'oauth_not_configured'));
      return;
    }

    const includePrivate = req.query.private === 'true' || req.query.private === '1';
    const state = authService.signOAuthState(redirectUri);
    const authorizeUrl = authService.buildGitHubOAuthUrl(state, includePrivate);
    res.redirect(authorizeUrl);
  }),
);

authRouter.get(
  '/github/callback',
  asyncHandler(async (req, res) => {
    const rawState = typeof req.query.state === 'string' ? req.query.state : undefined;
    const rawCode = typeof req.query.code === 'string' ? req.query.code : undefined;
    const oauthError = typeof req.query.error === 'string' ? req.query.error : undefined;

    let redirectUri = authService.getDefaultMobileRedirectUri();
    try {
      const verified = authService.verifyOAuthState(rawState);
      redirectUri = verified.redirectUri;
    } catch {
      res.redirect(appendQueryParam(redirectUri, 'error', 'invalid_oauth_state'));
      return;
    }

    if (oauthError) {
      res.redirect(appendQueryParam(redirectUri, 'error', oauthError));
      return;
    }

    if (!rawCode) {
      res.redirect(appendQueryParam(redirectUri, 'error', 'missing_oauth_code'));
      return;
    }

    try {
      const { sessionToken } = await authService.completeGitHubOAuth(rawCode);
      const env = getEnv();
      res.cookie(SESSION_COOKIE_NAME, sessionToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.NODE_ENV === 'production',
        maxAge: SESSION_MAX_AGE_MS,
        path: '/',
      });
      res.redirect(appendQueryParam(redirectUri, 'token', sessionToken));
    } catch {
      res.redirect(appendQueryParam(redirectUri, 'error', 'oauth_exchange_failed'));
    }
  }),
);

authRouter.post(
  '/pat',
  asyncHandler(async (req, res) => {
    const parsed = patSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError(parsed.error.issues[0]?.message || 'Invalid token payload.');
    }

    const { user, sessionToken } = await authService.authenticateWithPat(parsed.data.token);
    const env = getEnv();
    res.cookie(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      maxAge: SESSION_MAX_AGE_MS,
      path: '/',
    });

    res.json({ user, token: sessionToken });
  }),
);

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: getAuthenticatedUser(req) });
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});
