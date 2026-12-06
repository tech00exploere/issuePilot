import { and, eq } from 'drizzle-orm';
import { BadRequestError, NotFoundError } from '../common/errors';
import { getDb } from '../db';
import { watchlistItems, watchlists } from '../db/schema';
import type { StockSummary, WatchlistSummary } from '../types/models';
import { stocksService } from './stocks.service';

export class WatchlistsService {
  async getWatchlists(userId: string): Promise<WatchlistSummary[]> {
    const db = getDb();
    const rows = await db
      .select()
      .from(watchlists)
      .where(eq(watchlists.userId, userId));

    if (rows.length === 0) {
      // Create default "My Watchlist"
      const now = new Date();
      const [defaultWl] = await db
        .insert(watchlists)
        .values({
          userId,
          name: 'My Watchlist',
          position: 0,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      // Seed default stocks: RELIANCE, TCS, INFY
      for (const [idx, sym] of ['RELIANCE', 'TCS', 'INFY'].entries()) {
        await db.insert(watchlistItems).values({
          watchlistId: defaultWl.id,
          stockSymbol: sym,
          position: idx,
        });
      }

      return this.getWatchlists(userId);
    }

    const summaries: WatchlistSummary[] = [];
    for (const wl of rows) {
      const items = await db
        .select()
        .from(watchlistItems)
        .where(eq(watchlistItems.watchlistId, wl.id));

      const stocks: StockSummary[] = [];
      for (const item of items) {
        const s = stocksService.getStockBySymbol(item.stockSymbol);
        if (s) stocks.push(s);
      }

      summaries.push({
        id: wl.id,
        name: wl.name,
        position: wl.position,
        items: stocks,
      });
    }

    return summaries;
  }

  async createWatchlist(userId: string, name: string): Promise<WatchlistSummary> {
    const trimmed = name.trim();
    if (!trimmed) throw new BadRequestError('Watchlist name is required.');

    const db = getDb();
    const now = new Date();
    const [created] = await db
      .insert(watchlists)
      .values({
        userId,
        name: trimmed,
        position: 0,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return {
      id: created.id,
      name: created.name,
      position: created.position,
      items: [],
    };
  }

  async addStockToWatchlist(
    userId: string,
    watchlistId: string,
    symbol: string,
  ): Promise<WatchlistSummary> {
    const stock = stocksService.getStockBySymbol(symbol);
    if (!stock) throw new BadRequestError(`Stock '${symbol}' not found.`);

    const db = getDb();
    const [wl] = await db
      .select()
      .from(watchlists)
      .where(and(eq(watchlists.id, watchlistId), eq(watchlists.userId, userId)))
      .limit(1);

    if (!wl) throw new NotFoundError('Watchlist not found.');

    const [existing] = await db
      .select()
      .from(watchlistItems)
      .where(
        and(
          eq(watchlistItems.watchlistId, wl.id),
          eq(watchlistItems.stockSymbol, stock.symbol),
        ),
      )
      .limit(1);

    if (!existing) {
      await db.insert(watchlistItems).values({
        watchlistId: wl.id,
        stockSymbol: stock.symbol,
        position: 0,
      });
    }

    const all = await this.getWatchlists(userId);
    return all.find((w) => w.id === wl.id)!;
  }

  async removeStockFromWatchlist(
    userId: string,
    watchlistId: string,
    symbol: string,
  ): Promise<WatchlistSummary> {
    const db = getDb();
    const [wl] = await db
      .select()
      .from(watchlists)
      .where(and(eq(watchlists.id, watchlistId), eq(watchlists.userId, userId)))
      .limit(1);

    if (!wl) throw new NotFoundError('Watchlist not found.');

    await db
      .delete(watchlistItems)
      .where(
        and(
          eq(watchlistItems.watchlistId, wl.id),
          eq(watchlistItems.stockSymbol, symbol.toUpperCase()),
        ),
      );

    const all = await this.getWatchlists(userId);
    return all.find((w) => w.id === wl.id)!;
  }

  async deleteWatchlist(userId: string, watchlistId: string): Promise<void> {
    const db = getDb();
    await db
      .delete(watchlists)
      .where(and(eq(watchlists.id, watchlistId), eq(watchlists.userId, userId)));
  }
}

export const watchlistsService = new WatchlistsService();
