/** Overview cards each user has hidden. A card is one sub-account from one fund source. */
import { and, eq } from 'drizzle-orm';
import type { Db } from './client';
import { hiddenCards } from './schema';

export const cardKey = (fund: string, source: string) => `${fund}:${source}`;

export async function listHiddenCards(db: Db, email: string): Promise<string[]> {
  const rows = await db.select().from(hiddenCards).where(eq(hiddenCards.email, email.toLowerCase()));
  return rows.map((r) => cardKey(r.fund, r.source));
}

export async function setHiddenCard(db: Db, email: string, fund: string, source: string, hidden: boolean): Promise<void> {
  const key = { email: email.toLowerCase(), fund, source };
  if (hidden) await db.insert(hiddenCards).values(key).onConflictDoNothing();
  else await db.delete(hiddenCards).where(and(eq(hiddenCards.email, key.email), eq(hiddenCards.fund, fund), eq(hiddenCards.source, source)));
}
