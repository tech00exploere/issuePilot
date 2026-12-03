import { Router } from 'express';
import { z } from 'zod';
import { BadRequestError, asyncHandler, getRouteParam } from '../common/errors';
import { getAuthenticatedUser, requireAuth } from '../middleware/auth.middleware';
import { repositoriesService } from '../services/repositories.service';

const connectRepoSchema = z.object({
  repository: z.string().trim().min(1, 'Repository name or URL is required.'),
});

export const repositoriesRouter = Router();

repositoriesRouter.use(requireAuth);

repositoriesRouter.get(
  '/github/available',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const pageParam = typeof req.query.page === 'string' ? req.query.page : '1';
    const perPageParam = typeof req.query.perPage === 'string' ? req.query.perPage : '30';
    const search = typeof req.query.search === 'string' ? req.query.search : '';

    const page = Math.max(1, Number.parseInt(pageParam, 10) || 1);
    const perPage = Math.min(100, Math.max(1, Number.parseInt(perPageParam, 10) || 30));

    const repositories = await repositoriesService.listAvailableGitHubRepos(
      user.id,
      page,
      perPage,
      search,
    );
    res.json({ repositories });
  }),
);

repositoriesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const repositories = await repositoriesService.listConnectedRepositories(user.id);
    res.json({ repositories });
  }),
);

repositoriesRouter.post(
  '/connect',
  asyncHandler(async (req, res) => {
    const parsed = connectRepoSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError(
        parsed.error.issues[0]?.message || 'Invalid repository input.',
      );
    }

    const user = getAuthenticatedUser(req);
    const repository = await repositoriesService.connectRepository(
      user.id,
      parsed.data.repository,
    );
    res.json({ repository });
  }),
);

repositoriesRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const details = await repositoriesService.getRepositoryDetails(
      user.id,
      getRouteParam(req.params.id),
    );
    res.json(details);
  }),
);

repositoriesRouter.get(
  '/:id/tree',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const branch = typeof req.query.branch === 'string' ? req.query.branch : undefined;
    const refresh = req.query.refresh === 'true' || req.query.refresh === '1';
    const path = typeof req.query.path === 'string' ? req.query.path : undefined;

    const tree = await repositoriesService.getRepositoryTree(
      user.id,
      getRouteParam(req.params.id),
      {
        branch,
        refresh,
        path,
      },
    );
    res.json(tree);
  }),
);

repositoriesRouter.get(
  '/:id/file',
  asyncHandler(async (req, res) => {
    const filePath = typeof req.query.path === 'string' ? req.query.path : '';
    if (!filePath) {
      throw new BadRequestError('File path query parameter is required.');
    }

    const user = getAuthenticatedUser(req);
    const ref = typeof req.query.ref === 'string' ? req.query.ref : undefined;
    const file = await repositoriesService.getRepositoryFile(
      user.id,
      getRouteParam(req.params.id),
      filePath,
      ref,
    );
    res.json({ file });
  }),
);

repositoriesRouter.post(
  '/:id/sync',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const branch = typeof req.query.branch === 'string' ? req.query.branch : undefined;
    const synced = await repositoriesService.syncRepository(
      user.id,
      getRouteParam(req.params.id),
      branch,
    );
    res.json(synced);
  }),
);

repositoriesRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const result = await repositoriesService.disconnectRepository(
      user.id,
      getRouteParam(req.params.id),
    );
    res.json(result);
  }),
);
