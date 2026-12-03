import type { NextFunction, Request, Response } from 'express';
import { UnauthorizedError } from '../common/errors';
import { authService } from '../services/auth.service';
import type { AuthUser } from '../types/models';

export const SESSION_COOKIE_NAME = 'issuepilot_session';

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      return token;
    }
  }

  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken;
  }

  return null;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      throw new UnauthorizedError('Authentication required.');
    }

    const payload = authService.verifySessionToken(token);
    req.user = await authService.getUserById(payload.sub);
    next();
  } catch (error) {
    next(error);
  }
}

export function getAuthenticatedUser(req: Request): AuthUser {
  const authReq = req as AuthenticatedRequest;
  if (!authReq.user) {
    throw new UnauthorizedError('User context missing.');
  }
  return authReq.user;
}
