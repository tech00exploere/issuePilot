import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { AuthService } from '../auth/auth.service';
import type { DbService } from '../db';
import type { RepositoriesService } from '../repositories/repositories.service';
import { RagService } from './rag.service';

describe('RagService', () => {
  const now = new Date('2026-12-02T10:00:00.000Z');

  it('rejects empty questions before querying the database', async () => {
    const service = new RagService(
      {} as DbService,
      {} as AuthService,
      {} as RepositoriesService,
    );

    await expect(service.askQuestion('u1', 'r1', ' ')).rejects.toThrow(BadRequestException);
  });

  it('requires repository to be indexed before answering questions', async () => {
    const mockRepos = {
      requireOwnedRepository: async () => ({
        id: 'repo-1',
        userId: 'user-1',
        fullName: 'immich-app/immich',
        defaultBranch: 'main',
        indexStatus: 'pending',
        indexedChunksCount: 0,
      }),
    } as unknown as RepositoriesService;

    const service = new RagService({} as DbService, {} as AuthService, mockRepos);

    await expect(
      service.askQuestion('user-1', 'repo-1', 'How does upload work?'),
    ).rejects.toThrow('Repository must be indexed before asking codebase questions.');
  });

  it('maps indexing job and QA message database rows cleanly', () => {
    const service = new RagService(
      {} as DbService,
      {} as AuthService,
      {} as RepositoriesService,
    );

    const jobInfo = service.toIndexingJobInfo({
      id: 'job-1',
      repositoryId: 'repo-1',
      branch: 'main',
      status: 'completed',
      totalFiles: 120,
      processedFiles: 120,
      totalChunks: 420,
      errorMessage: null,
      startedAt: now,
      completedAt: now,
      createdAt: now,
      updatedAt: now,
    });
    expect(jobInfo.totalChunks).toBe(420);
    expect(jobInfo.completedAt).toBe('2026-12-02T10:00:00.000Z');

    const qaMsg = service.toQaMessage({
      id: 'msg-1',
      repositoryId: 'repo-1',
      userId: 'user-1',
      role: 'assistant',
      content: 'Upload handling happens in UploadService.',
      citations: [
        {
          filePath: 'server/src/upload.service.ts',
          startLine: 15,
          endLine: 45,
          language: 'TypeScript',
          symbolName: 'uploadAsset',
          snippet: 'async uploadAsset() {}',
          score: 0.92,
        },
      ],
      model: 'gemini-2.5-flash',
      createdAt: now,
    });
    expect(qaMsg.citations).toHaveLength(1);
    expect(qaMsg.citations[0].filePath).toBe('server/src/upload.service.ts');
  });
});
