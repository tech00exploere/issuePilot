import { Router } from 'express';
import { z } from 'zod';
import { BadRequestError, asyncHandler } from '../common/errors';
import { getAuthenticatedUser, requireAuth } from '../middleware/auth.middleware';
import { alertsService } from '../services/alerts.service';

const createAlertSchema = z.object({
  symbol: z.string().trim().min(1, 'Stock symbol is required.'),
  alertType: z.enum(['ABOVE', 'BELOW', 'PERCENT_CHANGE']),
  targetValue: z.number().positive('Target value must be positive.'),
});

export const alertsRouter = Router();

alertsRouter.use(requireAuth);

alertsRouter.get(
  '/alerts',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    const alerts = await alertsService.getAlerts(user.id);
    res.json({ alerts });
  }),
);

alertsRouter.post(
  '/alerts',
  asyncHandler(async (req, res) => {
    const parsed = createAlertSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError(
        parsed.error.issues[0]?.message || 'Invalid price alert payload.',
      );
    }
    const user = getAuthenticatedUser(req);
    const alert = await alertsService.createAlert(
      user.id,
      parsed.data.symbol,
      parsed.data.alertType,
      parsed.data.targetValue,
    );
    res.json({ alert });
  }),
);

alertsRouter.delete(
  '/alerts/:id',
  asyncHandler(async (req, res) => {
    const user = getAuthenticatedUser(req);
    await alertsService.deleteAlert(user.id, req.params.id);
    res.json({ ok: true });
  }),
);
