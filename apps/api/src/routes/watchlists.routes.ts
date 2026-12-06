import { Router } from 'express';
import { z } from 'zod';
import { BadRequestError, asyncHandler } from '../common/errors';
import { getAuthenticatedUser, requireAuth } from '../middleware/auth.middleware';
import { watchlistsService } from '../services/watchlists.service';

const createWatchlistSchema = z.object({
  name: z.string().trim().min(1, 'Watchlist name is required.').max(100),
});

const addStockSchema = z.object({
  symbol: z.string().trim().min(1, 'Stock symbol is required.'),
});

export const watchlistsRouter = Router();

watchlistsRouter.use(requireAuth);

watchlistsRouter.get(
  '/watchlists',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const watchlists = await watchlistsService.getWatchlists(user.id);
    res.json({ watchlists });
  }),
);

watchlistsRouter.post(
  '/watchlists',
  asyncHandler(async (req, res) => {
    const parsed = createWatchlistSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError(
        parsed.error.issues[0]?.message || 'Invalid watchlist payload.',
      );
    }
    const user = getAuthenticatedUser(req);
    const watchlist = await watchlistsService.createWatchlist(user.id, parsed.data.name);
    res.json({ watchlist });
  }),
);

watchlistsRouter.post(
  '/watchlists/:id/stocks',
  asyncHandler(async (req, res) => {
    const parsed = addStockSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError('Stock symbol is required.');
    }
    const user = getAuthenticatedUser(req);
    const watchlist = await watchlistsService.addStockToWatchlist(
      user.id,
      req.params.id,
      parsed.data.symbol,
    );
    res.json({ watchlist });
  }),
);

watchlistsRouter.delete(
  '/watchlists/:id/stocks/:symbol',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const watchlist = await watchlistsService.removeStockFromWatchlist(
      user.id,
      req.params.id,
      req.params.symbol,
    );
    res.json({ watchlist });
  }),
);

watchlistsRouter.delete(
  '/watchlists/:id',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    await watchlistsService.deleteWatchlist(user.id, req.params.id);
    res.json({ ok: true });
  }),
);
