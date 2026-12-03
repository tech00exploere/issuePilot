import { Router } from 'express';
import { z } from 'zod';
import { BadRequestError, asyncHandler, getRouteParam } from '../common/errors';
import { getAuthenticatedUser, requireAuth } from '../middleware/auth.middleware';
import { ragService } from '../services/rag.service';

const indexBodySchema = z
  .object({
    branch: z.string().trim().min(1).optional(),
  })
  .optional();

const askBodySchema = z.object({
  question: z.string().trim().min(2, 'Enter a question about the repository.').max(4000),
});

export const ragRouter = Router({ mergeParams: true });

ragRouter.use(requireAuth);

ragRouter.post(
  '/:id/index',
  asyncHandler(async (req, res) => {
    const parsed = indexBodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError('Invalid indexing payload.');
    }

    const user = getAuthenticatedUser(req);
    const status = await ragService.enqueueIndexing(
      user.id,
      getRouteParam(req.params.id),
      parsed.data?.branch,
    );
    res.status(202).json(status);
  }),
);

ragRouter.get(
  '/:id/index/status',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const status = await ragService.getIndexStatus(user.id, getRouteParam(req.params.id));
    res.json(status);
  }),
);

ragRouter.get(
  '/:id/qa',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const messages = await ragService.listQaMessages(user.id, getRouteParam(req.params.id));
    res.json({ messages });
  }),
);

ragRouter.post(
  '/:id/ask',
  asyncHandler(async (req, res) => {
    const parsed = askBodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError(
        parsed.error.issues[0]?.message || 'Invalid question payload.',
      );
    }

    const user = getAuthenticatedUser(req);
    const result = await ragService.askQuestion(
      user.id,
      getRouteParam(req.params.id),
      parsed.data.question,
    );
    res.json(result);
  }),
);

ragRouter.delete(
  '/:id/qa',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const result = await ragService.clearQaMessages(user.id, getRouteParam(req.params.id));
    res.json(result);
  }),
);
