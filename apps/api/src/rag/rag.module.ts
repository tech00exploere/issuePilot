import { Module } from '@nestjs/common';
import { RepositoriesModule } from '../repositories/repositories.module';
import { RagController } from './rag.controller';
import { RagService } from './rag.service';

@Module({
  imports: [RepositoriesModule],
  controllers: [RagController],
  providers: [RagService],
  exports: [RagService],
})
export class RagModule {}
