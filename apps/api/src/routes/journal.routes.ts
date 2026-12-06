import { Router } from 'express';
import { z } from 'zod';
import { BadRequestError, asyncHandler } from '../common/errors';
import { getAuthenticatedUser, requireAuth } from '../middleware/auth.middleware';
import { journalService } from '../services/journal.service';

const createJournalSchema = z.object({
  stockSymbol: z.string().trim().optional(),
  title: z.string().trim().min(1, 'Title is required.').max(200),
  content: z.string().trim().min(1, 'Content is required.'),
  tradeRationale: z.string().trim().optional(),
  priceTarget: z.number().positive().optional(),
});

export const journalRouter = Router();

journalRouter.use(requireAuth);

journalRouter.get(
  '/journal',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const entries = await journalService.getJournalEntries(user.id);
    res.json({ entries });
  }),
);

journalRouter.post(
  '/journal',
  asyncHandler(async (req, res) => {
    const parsed = createJournalSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError(
        parsed.error.issues[0]?.message || 'Invalid journal entry payload.',
      );
    }
    const user = getAuthenticatedUser(req);
    const entry = await journalService.createJournalEntry(user.id, parsed.data);
    res.json({ entry });
  }),
);

journalRouter.delete(
  '/journal/:id',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    await journalService.deleteJournalEntry(user.id, req.params.id);
    res.json({ ok: true });
  }),
);
