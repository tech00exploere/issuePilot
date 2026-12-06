import { and, eq } from 'drizzle-orm';
import { BadRequestError } from '../common/errors';
import { getDb } from '../db';
import { priceAlerts } from '../db/schema';
import type { PriceAlertSummary } from '../types/models';
import { stocksService } from './stocks.service';

export class AlertsService {
  async getAlerts(userId: string): Promise<PriceAlertSummary[]> {
    const db = getDb();
    const rows = await db
      .select()
      .from(priceAlerts)
      .where(eq(priceAlerts.userId, userId));

    return rows.map((row) => ({
      id: row.id,
      stockSymbol: row.stockSymbol,
      alertType: row.alertType,
      targetValue: Number.parseFloat(row.targetValue),
      isActive: row.isActive,
      triggeredAt: row.triggeredAt ? row.triggeredAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async createAlert(
    userId: string,
    stockSymbol: string,
    alertType: 'ABOVE' | 'BELOW' | 'PERCENT_CHANGE',
    targetValue: number,
  ): Promise<PriceAlertSummary> {
    const stock = stocksService.getStockBySymbol(stockSymbol);
    if (!stock) throw new BadRequestError(`Stock symbol '${stockSymbol}' not found.`);
    if (typeof targetValue !== 'number' || Number.isNaN(targetValue)) {
      throw new BadRequestError('Invalid target value.');
    }

    const db = getDb();
    const now = new Date();
    const [created] = await db
      .insert(priceAlerts)
      .values({
        userId,
        stockSymbol: stock.symbol,
        alertType,
        targetValue: targetValue.toFixed(2),
        isActive: true,
        createdAt: now,
      })
      .returning();

    return {
      id: created.id,
      stockSymbol: created.stockSymbol,
      alertType: created.alertType,
      targetValue: Number.parseFloat(created.targetValue),
      isActive: created.isActive,
      triggeredAt: null,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async deleteAlert(userId: string, alertId: string): Promise<void> {
    const db = getDb();
    await db
      .delete(priceAlerts)
      .where(and(eq(priceAlerts.id, alertId), eq(priceAlerts.userId, userId)));
  }
}

export const alertsService = new AlertsService();
