import type { AuthUser } from '@issuepilot/shared';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getEnv, isGitHubOAuthConfigured } from '../config/env';
import { AuthGuard, CurrentUser, SESSION_COOKIE_NAME } from './auth.guard';
import { AuthService } from './auth.service';

const OAUTH_STATE_COOKIE_NAME = 'issuepilot_oauth_state';
const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const patSchema = z.object({
  token: z.string().trim().min(10, 'Please enter a valid GitHub Personal Access Token.'),
});

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('config')
  getConfig() {
    return this.authService.getAuthConfig();
  }

  @Get('github')
  startGitHubOAuth(
    @Query('private') includePrivateParam: string | undefined,
    @Res() res: Response,
  ) {
    const env = getEnv();
    if (!isGitHubOAuthConfigured(env)) {
      const errorUrl = new URL('/', env.WEB_URL);
      errorUrl.searchParams.set('authError', 'oauth_not_configured');
      return res.redirect(errorUrl.toString());
    }

    const includePrivate = includePrivateParam === 'true' || includePrivateParam === '1';
    const state = this.authService.generateOAuthState();

    res.cookie(OAUTH_STATE_COOKIE_NAME, state, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      maxAge: 10 * 60 * 1000,
      path: '/',
    });

    const authorizeUrl = this.authService.buildGitHubOAuthUrl(state, includePrivate);
    return res.redirect(authorizeUrl);
  }

  @Get('github/callback')
  async handleGitHubCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') oauthError: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const env = getEnv();
    const expectedState = req.cookies?.[OAUTH_STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(OAUTH_STATE_COOKIE_NAME, { path: '/' });

    if (oauthError) {
      const url = new URL('/', env.WEB_URL);
      url.searchParams.set('authError', oauthError);
      return res.redirect(url.toString());
    }

    if (!code || !this.authService.verifyOAuthState(expectedState, state)) {
      const url = new URL('/', env.WEB_URL);
      url.searchParams.set('authError', 'invalid_oauth_state');
      return res.redirect(url.toString());
    }

    try {
      const { sessionToken } = await this.authService.completeGitHubOAuth(code);
      this.setSessionCookie(res, sessionToken);
      const dashboardUrl = new URL('/dashboard', env.WEB_URL);
      return res.redirect(dashboardUrl.toString());
    } catch {
      const url = new URL('/', env.WEB_URL);
      url.searchParams.set('authError', 'oauth_exchange_failed');
      return res.redirect(url.toString());
    }
  }

  @Post('pat')
  @HttpCode(HttpStatus.OK)
  async authenticateWithPat(
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: AuthUser }> {
    const parsed = patSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues[0]?.message || 'Invalid token payload.');
    }

    const { user, sessionToken } = await this.authService.authenticateWithPat(parsed.data.token);
    this.setSessionCookie(res, sessionToken);
    return { user };
  }

  @Get('me')
  @UseGuards(AuthGuard)
  getCurrentUser(@CurrentUser() user: AuthUser): { user: AuthUser } {
    return { user };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Res({ passthrough: true }) res: Response): { ok: true } {
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    return { ok: true };
  }

  private setSessionCookie(res: Response, sessionToken: string): void {
    const env = getEnv();
    res.cookie(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      maxAge: SESSION_MAX_AGE_MS,
      path: '/',
    });
  }
}
