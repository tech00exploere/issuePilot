import type {
  CodeCitation,
  IndexingJobInfo,
  QaMessage,
  RepositoryIndexStatusResponse,
} from '@issuepilot/shared';
import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { and, asc, desc, eq } from 'drizzle-orm';
import Redis from 'ioredis';
import { AuthService } from '../auth/auth.service';
import { getEnv } from '../config/env';
import { DbService } from '../db';
import {
  type IndexingJobRow,
  type QaMessageRow,
  connectedRepositories,
  indexingJobs,
  qaMessages,
} from '../db/schema';
import { RepositoriesService } from '../repositories/repositories.service';

const INDEX_QUEUE_NAME = 'repo-indexing';

interface IndexingJobPayload {
  jobId: string;
  repositoryId: string;
  userId: string;
  owner: string;
  repo: string;
  branch: string;
}

interface AiAskResponsePayload {
  answer: string;
  citations: CodeCitation[];
  model: string;
}

@Injectable()
export class RagService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RagService.name);
  private queueConnection: Redis | null = null;
  private workerConnection: Redis | null = null;
  private indexQueue: Queue<IndexingJobPayload> | null = null;
  private indexWorker: Worker<IndexingJobPayload> | null = null;
  private redisOfflineLogged = false;

  constructor(
    private readonly dbService: DbService,
    private readonly authService: AuthService,
    private readonly repositoriesService: RepositoriesService,
  ) {}

  onModuleInit(): void {
    const env = getEnv();
    if (env.NODE_ENV === 'test') {
      return;
    }

    const logRedisWarn = (context: string, err: Error) => {
      if (this.redisOfflineLogged) return;
      this.redisOfflineLogged = true;
      this.logger.warn(
        `${context}: Redis is unavailable (${err.message || 'connection refused'}). Background indexing will activate once Redis starts.`,
      );
    };

    this.queueConnection = new Redis(env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: null,
      enableOfflineQueue: false,
      retryStrategy: (times) => Math.min(times * 2000, 30_000),
    });
    this.queueConnection.on('ready', () => {
      this.redisOfflineLogged = false;
    });
    this.queueConnection.on('error', (err) => logRedisWarn('Queue connection', err));

    this.workerConnection = new Redis(env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: null,
      retryStrategy: (times) => Math.min(times * 2000, 30_000),
    });
    this.workerConnection.on('ready', () => {
      this.redisOfflineLogged = false;
    });
    this.workerConnection.on('error', (err) => logRedisWarn('Worker connection', err));

    this.indexQueue = new Queue<IndexingJobPayload>(INDEX_QUEUE_NAME, {
      connection: this.queueConnection,
      defaultJobOptions: {
        attempts: 2,
        backoff: { type: 'exponential', delay: 3000 },
        removeOnComplete: 50,
        removeOnFail: 50,
      },
    });
    this.indexQueue.on('error', (err) => logRedisWarn('BullMQ queue', err));

    this.indexWorker = new Worker<IndexingJobPayload>(
      INDEX_QUEUE_NAME,
      async (job) => {
        await this.processIndexingJob(job.data);
      },
      {
        connection: this.workerConnection,
        concurrency: 2,
      },
    );
    this.indexWorker.on('error', (err) => logRedisWarn('BullMQ worker', err));
  }

  async onModuleDestroy(): Promise<void> {
    await this.indexWorker?.close().catch(() => undefined);
    await this.indexQueue?.close().catch(() => undefined);
    await this.workerConnection?.quit().catch(() => undefined);
    await this.queueConnection?.quit().catch(() => undefined);
  }

  async enqueueIndexing(
    userId: string,
    repositoryId: string,
    branchOverride?: string,
  ): Promise<RepositoryIndexStatusResponse> {
    const repoRow = await this.repositoriesService.requireOwnedRepository(userId, repositoryId);
    const targetBranch = branchOverride?.trim() || repoRow.defaultBranch;

    const [latestJob] = await this.dbService.db
      .select()
      .from(indexingJobs)
      .where(eq(indexingJobs.repositoryId, repoRow.id))
      .orderBy(desc(indexingJobs.createdAt))
      .limit(1);

    if (
      latestJob &&
      (latestJob.status === 'queued' || latestJob.status === 'processing') &&
      Date.now() - latestJob.updatedAt.getTime() < 10 * 60 * 1000
    ) {
      return this.getIndexStatus(userId, repositoryId);
    }

    const now = new Date();
    const [createdJob] = await this.dbService.db
      .insert(indexingJobs)
      .values({
        repositoryId: repoRow.id,
        branch: targetBranch,
        status: 'queued',
        totalFiles: 0,
        processedFiles: 0,
        totalChunks: 0,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    await this.dbService.db
      .update(connectedRepositories)
      .set({
        indexStatus: 'indexing',
        indexError: null,
        updatedAt: now,
      })
      .where(eq(connectedRepositories.id, repoRow.id));

    try {
      await this.ensureQueueReady();
      await this.indexQueue!.add('index-repository', {
        jobId: createdJob.id,
        repositoryId: repoRow.id,
        userId,
        owner: repoRow.owner,
        repo: repoRow.name,
        branch: targetBranch,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Redis background queue is unreachable. Start Redis via `docker compose up -d redis`.';

      await this.markJobFailedInDb(repoRow.id, createdJob.id, message);
      throw new ServiceUnavailableException(
        'Background indexing queue (Redis) is unavailable. Make sure Redis is running and try again.',
      );
    }

    return this.getIndexStatus(userId, repositoryId);
  }

  async getIndexStatus(
    userId: string,
    repositoryId: string,
  ): Promise<RepositoryIndexStatusResponse> {
    const repoRow = await this.repositoriesService.requireOwnedRepository(userId, repositoryId);

    const [latestJob] = await this.dbService.db
      .select()
      .from(indexingJobs)
      .where(eq(indexingJobs.repositoryId, repoRow.id))
      .orderBy(desc(indexingJobs.createdAt))
      .limit(1);

    return {
      repositoryId: repoRow.id,
      indexStatus: repoRow.indexStatus,
      indexedBranch: repoRow.indexedBranch,
      indexedCommitSha: repoRow.indexedCommitSha,
      indexedChunksCount: repoRow.indexedChunksCount,
      lastIndexedAt: repoRow.lastIndexedAt ? repoRow.lastIndexedAt.toISOString() : null,
      indexError: repoRow.indexError,
      latestJob: latestJob ? this.toIndexingJobInfo(latestJob) : null,
    };
  }

  async listQaMessages(userId: string, repositoryId: string): Promise<QaMessage[]> {
    const repoRow = await this.repositoriesService.requireOwnedRepository(userId, repositoryId);
    const rows = await this.dbService.db
      .select()
      .from(qaMessages)
      .where(
        and(eq(qaMessages.repositoryId, repoRow.id), eq(qaMessages.userId, userId)),
      )
      .orderBy(asc(qaMessages.createdAt));

    return rows.map((row) => this.toQaMessage(row));
  }

  async clearQaMessages(userId: string, repositoryId: string): Promise<{ ok: true }> {
    const repoRow = await this.repositoriesService.requireOwnedRepository(userId, repositoryId);
    await this.dbService.db
      .delete(qaMessages)
      .where(
        and(eq(qaMessages.repositoryId, repoRow.id), eq(qaMessages.userId, userId)),
      );
    return { ok: true };
  }

  async askQuestion(
    userId: string,
    repositoryId: string,
    rawQuestion: string,
  ): Promise<{ userMessage: QaMessage; assistantMessage: QaMessage }> {
    const question = rawQuestion.trim();
    if (question.length < 2) {
      throw new BadRequestException('Question must be at least 2 characters long.');
    }

    const repoRow = await this.repositoriesService.requireOwnedRepository(userId, repositoryId);
    if (repoRow.indexStatus !== 'ready' || repoRow.indexedChunksCount === 0) {
      throw new BadRequestException(
        'Repository must be indexed before asking codebase questions.',
      );
    }

    const priorRows = await this.dbService.db
      .select()
      .from(qaMessages)
      .where(
        and(eq(qaMessages.repositoryId, repoRow.id), eq(qaMessages.userId, userId)),
      )
      .orderBy(desc(qaMessages.createdAt))
      .limit(6);

    const history = priorRows.reverse().map((row) => ({
      role: row.role,
      content: row.content,
    }));

    const aiPayload = await this.callAiService<AiAskResponsePayload>('/api/v1/ask', {
      repository_id: repoRow.id,
      repo_full_name: repoRow.fullName,
      branch: repoRow.indexedBranch || repoRow.defaultBranch,
      question,
      history,
      top_k: 10,
    });

    const userCreatedAt = new Date();
    const assistantCreatedAt = new Date(userCreatedAt.getTime() + 1);

    const [savedUserRow] = await this.dbService.db
      .insert(qaMessages)
      .values({
        repositoryId: repoRow.id,
        userId,
        role: 'user',
        content: question,
        citations: [],
        model: null,
        createdAt: userCreatedAt,
      })
      .returning();

    const [savedAssistantRow] = await this.dbService.db
      .insert(qaMessages)
      .values({
        repositoryId: repoRow.id,
        userId,
        role: 'assistant',
        content: aiPayload.answer,
        citations: aiPayload.citations ?? [],
        model: aiPayload.model ?? null,
        createdAt: assistantCreatedAt,
      })
      .returning();

    return {
      userMessage: this.toQaMessage(savedUserRow),
      assistantMessage: this.toQaMessage(savedAssistantRow),
    };
  }

  private async processIndexingJob(payload: IndexingJobPayload): Promise<void> {
    try {
      const githubToken = await this.authService.getDecryptedTokenForUser(payload.userId);
      await this.callAiService(
        '/api/v1/index',
        {
          job_id: payload.jobId,
          repository_id: payload.repositoryId,
          owner: payload.owner,
          repo: payload.repo,
          branch: payload.branch,
          github_token: githubToken,
        },
        300_000,
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unexpected failure in AI indexing worker.';
      await this.markJobFailedInDb(payload.repositoryId, payload.jobId, message);
      throw error;
    }
  }

  private async ensureQueueReady(): Promise<void> {
    if (!this.queueConnection || !this.indexQueue) {
      throw new Error('Indexing queue is not initialized.');
    }

    if (this.queueConnection.status === 'wait') {
      await this.queueConnection.connect();
    }

    await Promise.race([
      this.queueConnection.ping(),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('Redis connection timed out.')), 2500);
      }),
    ]);
  }

  private async callAiService<T>(
    endpointPath: string,
    body: unknown,
    timeoutMs = 45_000,
  ): Promise<T> {
    const env = getEnv();
    let response: Response;
    try {
      response = await fetch(`${env.AI_SERVICE_URL.replace(/\/+$/, '')}${endpointPath}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-AI-Service-Secret': env.AI_SERVICE_SECRET,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new ServiceUnavailableException(
        'IssuePilot AI service is unreachable. Start it with `docker compose up -d ai` or run uvicorn on port 8000.',
      );
    }

    if (!response.ok) {
      let detail = `AI service returned ${response.status}`;
      try {
        const errJson = (await response.json()) as { detail?: string };
        if (errJson.detail) {
          detail = errJson.detail;
        }
      } catch {
        // Ignore parse failure.
      }
      if (response.status === 503) {
        throw new ServiceUnavailableException(detail);
      }
      throw new BadGatewayException(detail);
    }

    return (await response.json()) as T;
  }

  private async markJobFailedInDb(
    repositoryId: string,
    jobId: string,
    errorMessage: string,
  ): Promise<void> {
    const now = new Date();
    const trimmed = errorMessage.slice(0, 1000);
    await this.dbService.db
      .update(indexingJobs)
      .set({
        status: 'failed',
        errorMessage: trimmed,
        completedAt: now,
        updatedAt: now,
      })
      .where(eq(indexingJobs.id, jobId));

    await this.dbService.db
      .update(connectedRepositories)
      .set({
        indexStatus: 'failed',
        indexError: trimmed,
        updatedAt: now,
      })
      .where(eq(connectedRepositories.id, repositoryId));
  }

  toIndexingJobInfo(row: IndexingJobRow): IndexingJobInfo {
    return {
      id: row.id,
      repositoryId: row.repositoryId,
      branch: row.branch,
      status: row.status,
      totalFiles: row.totalFiles,
      processedFiles: row.processedFiles,
      totalChunks: row.totalChunks,
      errorMessage: row.errorMessage,
      startedAt: row.startedAt ? row.startedAt.toISOString() : null,
      completedAt: row.completedAt ? row.completedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  toQaMessage(row: QaMessageRow): QaMessage {
    return {
      id: row.id,
      repositoryId: row.repositoryId,
      role: row.role,
      content: row.content,
      citations: row.citations ?? [],
      model: row.model,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
