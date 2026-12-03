import { createApp } from './app';
import { getEnv } from './config/env';
import { closeDb } from './db';
import { ragService } from './services/rag.service';

async function bootstrap(): Promise<void> {
  const env = getEnv();
  const app = createApp();

  ragService.startWorkers();

  const server = app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`IssuePilot Express API listening on http://localhost:${env.PORT}/api`);
  });

  const shutdown = async () => {
    server.close();
    await ragService.stopWorkers();
    await closeDb();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

void bootstrap();
