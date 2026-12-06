import { and, eq } from 'drizzle-orm';
import { BadRequestError } from '../common/errors';
import { getDb } from '../db';
import {
  holdings,
  paperOrders,
  portfolios,
} from '../db/schema';
import type {
  HoldingSummary,
  PaperOrderSummary,
  PortfolioSummary,
} from '../types/models';
import { stocksService } from './stocks.service';

const INITIAL_VIRTUAL_BALANCE = 100000.0;

export class PaperTradingService {
  async getOrCreatePortfolio(userId: string): Promise<PortfolioSummary> {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(portfolios)
      .where(eq(portfolios.userId, userId))
      .limit(1);

    let portfolioRow = existing;
    if (!portfolioRow) {
      const now = new Date();
      const [created] = await db
        .insert(portfolios)
        .values({
          userId,
          virtualBalance: INITIAL_VIRTUAL_BALANCE.toFixed(2),
          totalInvested: '0.00',
          realizedPnl: '0.00',
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      portfolioRow = created;
    }

    const holdingSummaries = await this.getHoldings(userId);

    const virtualBalance = Number.parseFloat(portfolioRow.virtualBalance);
    const realizedPnl = Number.parseFloat(portfolioRow.realizedPnl);

    let totalInvested = 0;
    let currentHoldingsValue = 0;
    let unrealizedPnl = 0;

    for (const h of holdingSummaries) {
      totalInvested += h.investedAmount;
      currentHoldingsValue += h.currentValue;
      unrealizedPnl += h.unrealizedPnl;
    }

    const currentPortfolioValue = virtualBalance + currentHoldingsValue;
    const totalPnl = realizedPnl + unrealizedPnl;
    const initialCapital = INITIAL_VIRTUAL_BALANCE;
    const totalPnlPercent = (totalPnl / initialCapital) * 100;

    return {
      id: portfolioRow.id,
      userId: portfolioRow.userId,
      virtualBalance: Math.round(virtualBalance * 100) / 100,
      totalInvested: Math.round(totalInvested * 100) / 100,
      currentPortfolioValue: Math.round(currentPortfolioValue * 100) / 100,
      totalPnl: Math.round(totalPnl * 100) / 100,
      totalPnlPercent: Math.round(totalPnlPercent * 100) / 100,
      realizedPnl: Math.round(realizedPnl * 100) / 100,
      unrealizedPnl: Math.round(unrealizedPnl * 100) / 100,
      updatedAt: portfolioRow.updatedAt.toISOString(),
    };
  }

  async getHoldings(userId: string): Promise<HoldingSummary[]> {
    const db = getDb();
    const [portfolio] = await db
      .select()
      .from(portfolios)
      .where(eq(portfolios.userId, userId))
      .limit(1);

    if (!portfolio) return [];

    const rows = await db
      .select()
      .from(holdings)
      .where(eq(holdings.portfolioId, portfolio.id));

    return rows.map((row) => {
      const stock = stocksService.getStockBySymbol(row.stockSymbol);
      const currentPrice = stock ? stock.currentPrice : Number.parseFloat(row.averageBuyPrice);
      const avgBuy = Number.parseFloat(row.averageBuyPrice);
      const qty = row.quantity;
      const invested = avgBuy * qty;
      const currentValue = currentPrice * qty;
      const unrealizedPnl = currentValue - invested;
      const pnlPercent = invested > 0 ? (unrealizedPnl / invested) * 100 : 0;

      return {
        id: row.id,
        stockSymbol: row.stockSymbol,
        companyName: stock?.companyName ?? row.stockSymbol,
        quantity: qty,
        averageBuyPrice: Math.round(avgBuy * 100) / 100,
        currentPrice: Math.round(currentPrice * 100) / 100,
        investedAmount: Math.round(invested * 100) / 100,
        currentValue: Math.round(currentValue * 100) / 100,
        unrealizedPnl: Math.round(unrealizedPnl * 100) / 100,
        unrealizedPnlPercent: Math.round(pnlPercent * 100) / 100,
      };
    });
  }

  async executeOrder(
    userId: string,
    symbol: string,
    orderType: 'BUY' | 'SELL',
    quantity: number,
  ): Promise<{ order: PaperOrderSummary; portfolio: PortfolioSummary }> {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new BadRequestError('Quantity must be a positive integer.');
    }

    const stock = stocksService.getStockBySymbol(symbol);
    if (!stock) {
      throw new BadRequestError(`Stock symbol '${symbol}' not found.`);
    }

    const db = getDb();
    const portfolioSummary = await this.getOrCreatePortfolio(userId);

    const [portfolioRow] = await db
      .select()
      .from(portfolios)
      .where(eq(portfolios.id, portfolioSummary.id))
      .limit(1);

    const currentBalance = Number.parseFloat(portfolioRow.virtualBalance);
    const executionPrice = stock.currentPrice;
    const totalAmount = executionPrice * quantity;
    const now = new Date();

    if (orderType === 'BUY') {
      if (currentBalance < totalAmount) {
        throw new BadRequestError(
          `Insufficient virtual balance (Required: ₹${totalAmount.toFixed(2)}, Available: ₹${currentBalance.toFixed(2)}).`,
        );
      }

      const [existingHolding] = await db
        .select()
        .from(holdings)
        .where(
          and(
            eq(holdings.portfolioId, portfolioRow.id),
            eq(holdings.stockSymbol, stock.symbol),
          ),
        )
        .limit(1);

      const nextBalance = currentBalance - totalAmount;

      if (existingHolding) {
        const oldQty = existingHolding.quantity;
        const oldAvg = Number.parseFloat(existingHolding.averageBuyPrice);
        const newQty = oldQty + quantity;
        const newAvg = (oldQty * oldAvg + totalAmount) / newQty;

        await db
          .update(holdings)
          .set({
            quantity: newQty,
            averageBuyPrice: newAvg.toFixed(2),
            updatedAt: now,
          })
          .where(eq(holdings.id, existingHolding.id));
      } else {
        await db.insert(holdings).values({
          portfolioId: portfolioRow.id,
          stockSymbol: stock.symbol,
          quantity,
          averageBuyPrice: executionPrice.toFixed(2),
          currentValue: totalAmount.toFixed(2),
          unrealizedPnl: '0.00',
          updatedAt: now,
        });
      }

      await db
        .update(portfolios)
        .set({
          virtualBalance: nextBalance.toFixed(2),
          updatedAt: now,
        })
        .where(eq(portfolios.id, portfolioRow.id));
    } else {
      // SELL
      const [existingHolding] = await db
        .select()
        .from(holdings)
        .where(
          and(
            eq(holdings.portfolioId, portfolioRow.id),
            eq(holdings.stockSymbol, stock.symbol),
          ),
        )
        .limit(1);

      if (!existingHolding || existingHolding.quantity < quantity) {
        const owned = existingHolding?.quantity ?? 0;
        throw new BadRequestError(
          `Insufficient holding quantity for ${stock.symbol} (Owned: ${owned}, Attempted: ${quantity}).`,
        );
      }

      const avgBuy = Number.parseFloat(existingHolding.averageBuyPrice);
      const tradeRealizedPnl = (executionPrice - avgBuy) * quantity;
      const currentRealizedPnl = Number.parseFloat(portfolioRow.realizedPnl);
      const nextRealizedPnl = currentRealizedPnl + tradeRealizedPnl;
      const nextBalance = currentBalance + totalAmount;
      const remainingQty = existingHolding.quantity - quantity;

      if (remainingQty === 0) {
        await db.delete(holdings).where(eq(holdings.id, existingHolding.id));
      } else {
        await db
          .update(holdings)
          .set({
            quantity: remainingQty,
            updatedAt: now,
          })
          .where(eq(holdings.id, existingHolding.id));
      }

      await db
        .update(portfolios)
        .set({
          virtualBalance: nextBalance.toFixed(2),
          realizedPnl: nextRealizedPnl.toFixed(2),
          updatedAt: now,
        })
        .where(eq(portfolios.id, portfolioRow.id));
    }

    const [createdOrder] = await db
      .insert(paperOrders)
      .values({
        portfolioId: portfolioRow.id,
        stockSymbol: stock.symbol,
        orderType,
        quantity,
        executionPrice: executionPrice.toFixed(2),
        totalAmount: totalAmount.toFixed(2),
        status: 'EXECUTED',
        executedAt: now,
      })
      .returning();

    const orderSummary: PaperOrderSummary = {
      id: createdOrder.id,
      stockSymbol: createdOrder.stockSymbol,
      orderType: createdOrder.orderType,
      quantity: createdOrder.quantity,
      executionPrice: Number.parseFloat(createdOrder.executionPrice),
      totalAmount: Number.parseFloat(createdOrder.totalAmount),
      status: createdOrder.status,
      executedAt: createdOrder.executedAt.toISOString(),
    };

    const updatedPortfolio = await this.getOrCreatePortfolio(userId);

    return {
      order: orderSummary,
      portfolio: updatedPortfolio,
    };
  }

  async getOrders(userId: string): Promise<PaperOrderSummary[]> {
    const db = getDb();
    const portfolio = await this.getOrCreatePortfolio(userId);

    const rows = await db
      .select()
      .from(paperOrders)
      .where(eq(paperOrders.portfolioId, portfolio.id));

    return rows.map((row) => ({
      id: row.id,
      stockSymbol: row.stockSymbol,
      orderType: row.orderType,
      quantity: row.quantity,
      executionPrice: Number.parseFloat(row.executionPrice),
      totalAmount: Number.parseFloat(row.totalAmount),
      status: row.status,
      executedAt: row.executedAt.toISOString(),
    }));
  }

  async resetPortfolio(userId: string): Promise<PortfolioSummary> {
    const db = getDb();
    const portfolio = await this.getOrCreatePortfolio(userId);
    const now = new Date();

    await db.delete(holdings).where(eq(holdings.portfolioId, portfolio.id));
    await db.delete(paperOrders).where(eq(paperOrders.portfolioId, portfolio.id));

    await db
      .update(portfolios)
      .set({
        virtualBalance: INITIAL_VIRTUAL_BALANCE.toFixed(2),
        totalInvested: '0.00',
        realizedPnl: '0.00',
        updatedAt: now,
      })
      .where(eq(portfolios.id, portfolio.id));

    return this.getOrCreatePortfolio(userId);
  }
}

export const paperTradingService = new PaperTradingService();
