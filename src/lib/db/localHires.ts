/** The local hires and their monthly service fee (the payslip sheet). */
import { asc } from 'drizzle-orm';
import type { LocalHire } from '../engine/localHires';
import type { Db } from './client';
import { localHires } from './schema';

export async function listLocalHires(db: Db): Promise<LocalHire[]> {
  const rows = await db.select().from(localHires).orderBy(asc(localHires.sort), asc(localHires.name));
  return rows.map((r) => ({ name: r.name, fund: r.fund, active: r.active, housing: r.housingCents, medical: r.medicalCents, basic: r.basicCents, left: r.leftMonth }));
}

/** Replaces the list, keeping the order given. */
export async function replaceLocalHires(db: Db, hires: readonly LocalHire[]): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(localHires);
    if (hires.length) {
      await tx.insert(localHires).values(hires.map((h, sort) => ({
        name: h.name, fund: h.fund, active: h.active, housingCents: h.housing, medicalCents: h.medical, basicCents: h.basic, leftMonth: h.left, sort,
      })));
    }
  });
}
