import { Router } from 'express';
import { asyncHandler, getRouteParam } from '../common/errors';
import { getAuthenticatedUser, requireAuth } from '../middleware/auth.middleware';
import { contributionsService } from '../services/contributions.service';

export const contributionsRouter = Router();

contributionsRouter.use(requireAuth);

contributionsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const repoId =
      typeof req.query.repoId === 'string' && req.query.repoId.trim()
        ? req.query.repoId.trim()
        : undefined;

    const dashboard = await contributionsService.getDashboard(user.id, {
      repoId,
    });
    res.json(dashboard);
  }),
);

contributionsRouter.post(
  '/track',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const contribution = await contributionsService.trackIssue(user.id, req.body);
    res.status(201).json({ contribution });
  }),
);

contributionsRouter.delete(
  '/:contributionId',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    await contributionsService.removeTrackedContribution(
      user.id,
      getRouteParam(req.params.contributionId, 'contributionId'),
    );
    res.json({ deleted: true });
  }),
);

export const repoPullRequestsRouter = Router({ mergeParams: true });

repoPullRequestsRouter.use(requireAuth);

repoPullRequestsRouter.get(
  '/:id/pulls',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const state =
      req.query.state === 'open' || req.query.state === 'closed'
        ? req.query.state
        : 'all';

    const result = await contributionsService.listRepositoryPullRequests(
      user.id,
      getRouteParam(req.params.id),
      state,
    );
    res.json(result);
  }),
);
