import { Router } from 'express';
import { z } from 'zod';
import { BadRequestError, asyncHandler } from '../common/errors';
import { getAuthenticatedUser, requireAuth } from '../middleware/auth.middleware';
import { paperTradingService } from '../services/paper-trading.service';

const executeOrderSchema = z.object({
  symbol: z.string().trim().min(1, 'Stock symbol is required.'),
  orderType: z.enum(['BUY', 'SELL']),
  quantity: z.number().int().positive('Quantity must be a positive integer.'),
});

export const paperTradingRouter = Router();

paperTradingRouter.use(requireAuth);

paperTradingRouter.get(
  '/portfolio',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const portfolio = await paperTradingService.getOrCreatePortfolio(user.id);
    res.json({ portfolio });
  }),
);

paperTradingRouter.get(
  '/portfolio/holdings',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const holdings = await paperTradingService.getHoldings(user.id);
    res.json({ holdings });
  }),
);

paperTradingRouter.post(
  '/paper-trading/orders',
  asyncHandler(async (req, res) => {
    const parsed = executeOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError(
        parsed.error.issues[0]?.message || 'Invalid paper trading order payload.',
      );
    }

    const user = getAuthenticatedUser(req);
    const result = await paperTradingService.executeOrder(
      user.id,
      parsed.data.symbol,
      parsed.data.orderType,
      parsed.data.quantity,
    );

    res.json(result);
  }),
);

paperTradingRouter.get(
  '/paper-trading/orders',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const orders = await paperTradingService.getOrders(user.id);
    res.json({ orders });
  }),
);

paperTradingRouter.post(
  '/paper-trading/reset',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const portfolio = await paperTradingService.resetPortfolio(user.id);
    res.json({ portfolio });
  }),
);
