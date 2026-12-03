import { Router } from 'express';
import { asyncHandler } from '../common/errors';
import { getEnv } from '../config/env';
import { checkDbHealth } from '../db';

export const healthRouter = Router();

async function checkAiHealth(aiServiceUrl: string): Promise<boolean> {
  try {
    const response = await fetch(`${aiServiceUrl.replace(/\/+$/, '')}/health`, {
      signal: AbortSignal.timeout(1500),
    });
    return response.ok;
  } catch {
    return false;
  }
}

healthRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const env = getEnv();
    const [dbOk, aiOk] = await Promise.all([
      checkDbHealth(),
      checkAiHealth(env.AI_SERVICE_URL),
    ]);

    res.json({
      status: dbOk ? 'ok' : 'degraded',
      service: 'issuepilot-express-api',
      database: dbOk ? 'connected' : 'unreachable',
      aiService: aiOk ? 'connected' : 'unreachable',
      timestamp: new Date().toISOString(),
    });
  }),
);
