import type { AuthUser } from '@issuepilot/shared';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { RepositoriesService } from './repositories.service';

const connectRepoSchema = z.object({
  repository: z.string().trim().min(1, 'Repository name or URL is required.'),
});

@Controller('repositories')
@UseGuards(AuthGuard)
export class RepositoriesController {
  constructor(private readonly repositoriesService: RepositoriesService) {}

  @Get('github/available')
  async listAvailableGitHubRepos(
    @CurrentUser() user: AuthUser,
    @Query('page') pageParam?: string,
    @Query('perPage') perPageParam?: string,
    @Query('search') search?: string,
  ) {
    const page = Math.max(1, Number.parseInt(pageParam ?? '1', 10) || 1);
    const perPage = Math.min(100, Math.max(1, Number.parseInt(perPageParam ?? '30', 10) || 30));
    const repositories = await this.repositoriesService.listAvailableGitHubRepos(
      user.id,
      page,
      perPage,
      search ?? '',
    );
    return { repositories };
  }

  @Get()
  async listConnected(@CurrentUser() user: AuthUser) {
    const repositories = await this.repositoriesService.listConnectedRepositories(user.id);
    return { repositories };
  }

  @Post('connect')
  async connectRepository(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = connectRepoSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues[0]?.message || 'Invalid repository input.');
    }

    const repository = await this.repositoriesService.connectRepository(
      user.id,
      parsed.data.repository,
    );
    return { repository };
  }

  @Get(':id')
  async getDetails(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.repositoriesService.getRepositoryDetails(user.id, id);
  }

  @Get(':id/tree')
  async getTree(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('branch') branch?: string,
    @Query('refresh') refresh?: string,
    @Query('path') path?: string,
  ) {
    return this.repositoriesService.getRepositoryTree(user.id, id, {
      branch,
      refresh: refresh === 'true' || refresh === '1',
      path,
    });
  }

  @Get(':id/file')
  async getFile(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('path') filePath?: string,
    @Query('ref') ref?: string,
  ) {
    if (!filePath) {
      throw new BadRequestException('File path query parameter is required.');
    }
    const file = await this.repositoriesService.getRepositoryFile(user.id, id, filePath, ref);
    return { file };
  }

  @Post(':id/sync')
  async syncRepository(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('branch') branch?: string,
  ) {
    return this.repositoriesService.syncRepository(user.id, id, branch);
  }

  @Delete(':id')
  async disconnectRepository(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.repositoriesService.disconnectRepository(user.id, id);
  }
}
