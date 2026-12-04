import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { errorMiddleware } from './common/errors';
import { authRouter } from './routes/auth.routes';
import { healthRouter } from './routes/health.routes';
import { issuesRouter } from './routes/issues.routes';
import {
  contributionsRouter,
  repoPullRequestsRouter,
} from './routes/contributions.routes';
import { ragRouter } from './routes/rag.routes';
import { repositoriesRouter } from './routes/repositories.routes';

export function createApp(): Express {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: true,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/', (_req, res) => {
    res.json({
      service: 'issuepilot-express-api',
      status: 'running',
      health: '/api/health',
    });
  });

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/repositories', repositoriesRouter);
  app.use('/api/repositories', ragRouter);
  app.use('/api/repositories', issuesRouter);
  app.use('/api/repositories', repoPullRequestsRouter);
  app.use('/api/contributions', contributionsRouter);

  app.use((_req, res) => {
    res.status(404).json({ statusCode: 404, message: 'Route not found.' });
  });

  app.use(errorMiddleware);

  return app;
}
