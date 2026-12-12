/** Writes to the Ledger and the statement lines, each together with its audit trail. */
import { and, desc, eq, like } from 'drizzle-orm';
import type { LedgerEntry, StatementLine } from '../engine/types';
import { entryToRow, rowToEntry, rowToStatement, statementToRow } from './books';
import type { Db } from './client';
import { auditLog, fiscalYears, ledgerEntries, statementLines } from './schema';

export interface EntryMeta {
  createdBy: string;
  createdAt: Date;
  approvedBy: string;
  approvedAt: Date | null;
  updatedBy: string;
  updatedAt: Date | null;
}

export interface AuditEntry {
  id: string;
  action: string;
  by: string;
  at: Date;
  reason: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Entity = 'ENTRY' | 'STATEMENT';

function audit(tx: Tx, entity: Entity, entityId: string, action: string, by: string, change: { reason?: string; before?: unknown; after?: unknown } = {}) {
  return tx.insert(auditLog).values({
    id: crypto.randomUUID(), entity, entityId, action, by, reason: change.reason ?? '', before: change.before ?? null, after: change.after ?? null,
  });
}

export async function findEntry(db: Db, id: string): Promise<{ entry: LedgerEntry; meta: EntryMeta } | null> {
  const [r] = await db.select().from(ledgerEntries).where(eq(ledgerEntries.id, id)).limit(1);
  if (!r) return null;
  return {
    entry: rowToEntry(r),
    meta: { createdBy: r.createdBy, createdAt: r.createdAt, approvedBy: r.approvedBy, approvedAt: r.approvedAt, updatedBy: r.updatedBy, updatedAt: r.updatedAt },
  };
}

export async function entryIdsForMonth(db: Db, date: string): Promise<string[]> {
  const rows = await db.select({ id: ledgerEntries.id }).from(ledgerEntries).where(like(ledgerEntries.id, `L-${date.slice(0, 4)}${date.slice(5, 7)}-%`));
  return rows.map((r) => r.id);
}

/** A POSTED entry records its creator as the approver: an Admin posting directly. */
export async function insertEntry(db: Db, entry: LedgerEntry, by: string): Promise<void> {
  await db.transaction(async (tx) => {
    const posted = entry.status === 'POSTED' ? { approvedBy: by, approvedAt: new Date() } : {};
    await tx.insert(ledgerEntries).values({ ...entryToRow(entry), createdBy: by, ...posted });
    await audit(tx, 'ENTRY', entry.id, 'CREATE', by, { after: entry });
  });
}

export async function saveEntryEdit(db: Db, before: LedgerEntry, after: LedgerEntry, by: string, reason: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.update(ledgerEntries).set({ ...entryToRow(after), id: before.id, updatedBy: by, updatedAt: new Date() }).where(eq(ledgerEntries.id, before.id));
    await audit(tx, 'ENTRY', before.id, 'EDIT', by, { reason, before, after });
  });
}

export async function setEntryStatus(db: Db, entry: LedgerEntry, status: 'POSTED' | 'VOID', by: string, reason = ''): Promise<void> {
  await db.transaction(async (tx) => {
    const now = new Date();
    await tx.update(ledgerEntries)
      .set(status === 'POSTED' ? { status, approvedBy: by, approvedAt: now } : { status, updatedBy: by, updatedAt: now })
      .where(eq(ledgerEntries.id, entry.id));
    await audit(tx, 'ENTRY', entry.id, status === 'POSTED' ? 'APPROVE' : 'VOID', by, { reason, before: { status: entry.status }, after: { status } });
  });
}

export async function listAudit(db: Db, entity: Entity, entityId: string): Promise<AuditEntry[]> {
  const rows = await db.select().from(auditLog).where(and(eq(auditLog.entity, entity), eq(auditLog.entityId, entityId))).orderBy(desc(auditLog.at));
  return rows.map((r) => ({
    id: r.id, action: r.action, by: r.by, at: r.at, reason: r.reason,
    before: (r.before as Record<string, unknown> | null) ?? null, after: (r.after as Record<string, unknown> | null) ?? null,
  }));
}

export async function isYearClosed(db: Db, year: number): Promise<boolean> {
  const [r] = await db.select().from(fiscalYears).where(eq(fiscalYears.year, year)).limit(1);
  return r?.status === 'CLOSED';
}

export async function findStatement(db: Db, id: string): Promise<StatementLine | null> {
  const [r] = await db.select().from(statementLines).where(eq(statementLines.id, id)).limit(1);
  return r ? rowToStatement(r) : null;
}

export async function statementIdsFor(db: Db, account: string, date: string): Promise<string[]> {
  const rows = await db.select({ id: statementLines.id }).from(statementLines).where(like(statementLines.id, `${account.replace(/-/g, '')}-${date.slice(0, 7)}-%`));
  return rows.map((r) => r.id);
}

export async function insertStatement(db: Db, line: StatementLine, by: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.insert(statementLines).values({ ...statementToRow(line), createdBy: by });
    await audit(tx, 'STATEMENT', line.id, 'CREATE', by, { after: line });
  });
}

export async function saveStatementEdit(db: Db, before: StatementLine, after: StatementLine, by: string, reason: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.update(statementLines).set({ ...statementToRow(after), id: before.id }).where(eq(statementLines.id, before.id));
    await audit(tx, 'STATEMENT', before.id, 'EDIT', by, { reason, before, after });
  });
}
