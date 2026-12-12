/** The payor list: people who may pay office expenses personally and be paid back. */
import { asc, eq } from 'drizzle-orm';
import type { Db } from './client';
import { payors } from './schema';

export async function listPayors(db: Db): Promise<string[]> {
  const rows = await db.select().from(payors).where(eq(payors.active, true)).orderBy(asc(payors.sort), asc(payors.name));
  return rows.map((r) => r.name);
}

/** Replaces the list, keeping the order given. */
export async function replacePayors(db: Db, names: string[]): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(payors);
    if (names.length) await tx.insert(payors).values(names.map((name, sort) => ({ name, sort })));
  });
}
