import { Controller, Get } from '@nestjs/common';
import { getEnv } from '../config/env';
import { DbService } from '../db';

@Controller('health')
export class HealthController {
  constructor(private readonly dbService: DbService) {}

  @Get()
  async check() {
    const env = getEnv();
    const [dbOk, aiOk] = await Promise.all([
      this.dbService.checkHealth(),
      this.checkAiHealth(env.AI_SERVICE_URL),
    ]);

    return {
      status: dbOk ? 'ok' : 'degraded',
      service: 'issuepilot-api',
      database: dbOk ? 'connected' : 'unreachable',
      aiService: aiOk ? 'connected' : 'unreachable',
      timestamp: new Date().toISOString(),
    };
  }

  private async checkAiHealth(aiServiceUrl: string): Promise<boolean> {
    try {
      const response = await fetch(`${aiServiceUrl.replace(/\/+$/, '')}/health`, {
        signal: AbortSignal.timeout(1500),
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}
