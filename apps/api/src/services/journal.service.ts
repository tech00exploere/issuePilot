import { and, eq } from 'drizzle-orm';
import { BadRequestError } from '../common/errors';
import { getDb } from '../db';
import { journalEntries } from '../db/schema';
import type { JournalEntrySummary } from '../types/models';

export class JournalService {
  async getJournalEntries(userId: string): Promise<JournalEntrySummary[]> {
    const db = getDb();
    const rows = await db
      .select()
      .from(journalEntries)
      .where(eq(journalEntries.userId, userId));

    return rows.map((row) => ({
      id: row.id,
      stockSymbol: row.stockSymbol,
      title: row.title,
      content: row.content,
      tradeRationale: row.tradeRationale,
      priceTarget: row.priceTarget ? Number.parseFloat(row.priceTarget) : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
  }

  async createJournalEntry(
    userId: string,
    payload: {
      stockSymbol?: string;
      title: string;
      content: string;
      tradeRationale?: string;
      priceTarget?: number;
    },
  ): Promise<JournalEntrySummary> {
    if (!payload.title || !payload.title.trim()) {
      throw new BadRequestError('Title is required.');
    }
    if (!payload.content || !payload.content.trim()) {
      throw new BadRequestError('Content is required.');
    }

    const db = getDb();
    const now = new Date();
    const [created] = await db
      .insert(journalEntries)
      .values({
        userId,
        stockSymbol: payload.stockSymbol?.trim().toUpperCase() ?? null,
        title: payload.title.trim(),
        content: payload.content.trim(),
        tradeRationale: payload.tradeRationale?.trim() ?? null,
        priceTarget: payload.priceTarget ? payload.priceTarget.toFixed(2) : null,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return {
      id: created.id,
      stockSymbol: created.stockSymbol,
      title: created.title,
      content: created.content,
      tradeRationale: created.tradeRationale,
      priceTarget: created.priceTarget ? Number.parseFloat(created.priceTarget) : null,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async deleteJournalEntry(userId: string, entryId: string): Promise<void> {
    const db = getDb();
    await db
      .delete(journalEntries)
      .where(
        and(eq(journalEntries.id, entryId), eq(journalEntries.userId, userId)),
      );
  }
}

export const journalService = new JournalService();
