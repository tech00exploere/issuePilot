import { Global, Module } from '@nestjs/common';
import { GitHubClient } from './github.client';

@Global()
@Module({
  providers: [GitHubClient],
  exports: [GitHubClient],
})
export class GitHubModule {}
