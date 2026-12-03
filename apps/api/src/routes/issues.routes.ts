import { Router } from 'express';
import { asyncHandler, getRouteParam } from '../common/errors';
import { getAuthenticatedUser, requireAuth } from '../middleware/auth.middleware';
import { issuesService } from '../services/issues.service';

export const issuesRouter = Router({ mergeParams: true });

issuesRouter.use(requireAuth);

issuesRouter.get(
  '/:id/issues',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const state =
      req.query.state === 'closed' || req.query.state === 'all'
        ? req.query.state
        : 'open';
    const filter =
      req.query.filter === 'beginner' || req.query.filter === 'unassigned'
        ? req.query.filter
        : 'all';
    const sort = req.query.sort === 'updated' ? 'updated' : 'recommended';
    const search = typeof req.query.search === 'string' ? req.query.search : '';

    const issues = await issuesService.listIssues(user.id, getRouteParam(req.params.id), {
      state,
      filter,
      sort,
      search,
    });
    res.json({ issues });
  }),
);

issuesRouter.get(
  '/:id/issues/:issueNumber',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const issueNumber = Number.parseInt(
      getRouteParam(req.params.issueNumber, 'issueNumber'),
      10,
    );
    const detail = await issuesService.getIssueDetail(
      user.id,
      getRouteParam(req.params.id),
      issueNumber,
    );
    res.json(detail);
  }),
);

issuesRouter.post(
  '/:id/issues/:issueNumber/analyze',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const issueNumber = Number.parseInt(
      getRouteParam(req.params.issueNumber, 'issueNumber'),
      10,
    );
    const refresh = req.query.refresh === 'true' || req.query.refresh === '1';

    const analysis = await issuesService.analyzeIssue(
      user.id,
      getRouteParam(req.params.id),
      issueNumber,
      refresh,
    );
    res.json({ analysis });
  }),
);
