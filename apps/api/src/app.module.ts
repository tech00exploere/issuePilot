import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { DbModule } from './db/db.module';
import { GitHubModule } from './github/github.module';
import { HealthController } from './health/health.controller';
import { RagModule } from './rag/rag.module';
import { RepositoriesModule } from './repositories/repositories.module';

@Module({
  imports: [DbModule, GitHubModule, AuthModule, RepositoriesModule, RagModule],
  controllers: [HealthController],
})
export class AppModule {}
