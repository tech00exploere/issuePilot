import type { AuthUser } from '@issuepilot/shared';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { RagService } from './rag.service';

const indexBodySchema = z
  .object({
    branch: z.string().trim().min(1).optional(),
  })
  .optional();

const askBodySchema = z.object({
  question: z.string().trim().min(2, 'Enter a question about the repository.').max(4000),
});

@Controller('repositories/:id')
@UseGuards(AuthGuard)
export class RagController {
  constructor(private readonly ragService: RagService) {}

  @Post('index')
  @HttpCode(HttpStatus.ACCEPTED)
  async startIndexing(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = indexBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException('Invalid indexing payload.');
    }

    return this.ragService.enqueueIndexing(user.id, id, parsed.data?.branch);
  }

  @Get('index/status')
  async getIndexStatus(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.ragService.getIndexStatus(user.id, id);
  }

  @Get('qa')
  async listQaMessages(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const messages = await this.ragService.listQaMessages(user.id, id);
    return { messages };
  }

  @Post('ask')
  async askQuestion(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = askBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues[0]?.message || 'Invalid question payload.');
    }

    return this.ragService.askQuestion(user.id, id, parsed.data.question);
  }

  @Delete('qa')
  async clearQaMessages(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.ragService.clearQaMessages(user.id, id);
  }
}
