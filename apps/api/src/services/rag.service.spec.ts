import { describe, expect, it, vi } from 'vitest';
import { BadRequestError } from '../common/errors';
import { RagService } from './rag.service';
import { repositoriesService } from './repositories.service';

describe('RagService (Express)', () => {
  const now = new Date('2026-12-03T10:00:00.000Z');

  it('rejects empty questions before querying the database', async () => {
    const service = new RagService();
    await expect(service.askQuestion('u1', 'r1', ' ')).rejects.toThrow(BadRequestError);
  });

  it('requires repository to be indexed before answering questions', async () => {
    const spy = vi
      .spyOn(repositoriesService, 'requireOwnedRepository')
      .mockResolvedValueOnce({
        id: 'repo-1',
        userId: 'user-1',
        fullName: 'immich-app/immich',
        defaultBranch: 'main',
        indexStatus: 'pending',
        indexedChunksCount: 0,
      } as never);

    try {
      const service = new RagService();
      await expect(
        service.askQuestion('user-1', 'repo-1', 'How does upload work?'),
      ).rejects.toThrow('Repository must be indexed before asking codebase questions.');
    } finally {
      spy.mockRestore();
    }
  });

  it('maps indexing job and QA message database rows cleanly', () => {
    const service = new RagService();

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
    expect(jobInfo.completedAt).toBe('2026-12-03T10:00:00.000Z');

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
