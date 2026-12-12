/** Reference data an Admin maintains in Settings: bank accounts, sub-accounts, ADAs/ADLs and the books years. */
import { and, asc, desc, eq, ne, or, sql, type SQL } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { POST_SETTING_KEYS, type PostSettings } from '../post';
import type { Db } from './client';
import {
  appSettings, appUsers, auditLog, authorities, authorityLines, bankAccounts, fiscalYears, funds, ledgerEntries, liquidationMonths, localHires,
  payors, programs, reports, statementLines, uacs,
} from './schema';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export type SettingsEntity = 'ACCOUNT' | 'FUND' | 'AUTHORITY' | 'YEAR' | 'MONTH' | 'POST' | 'UACS' | 'PROGRAM';

/** Every change here is kept in the audit log with what it was before, like ledger edits. */
function audit(tx: Tx, entity: SettingsEntity, entityId: string, action: string, by: string, before: unknown, after: unknown, reason = '') {
  return tx.insert(auditLog).values({ id: crypto.randomUUID(), entity, entityId, action, by, reason, before: before ?? null, after: after ?? null });
}

export interface BankAccountRow { id: string; name: string; accountNo: string; currency: string; kind: string }
export interface FundRow { id: string; name: string; category: string; station: string; defaultAuthorityType: string; homeAccount: string; active: boolean }
export interface UacsRow { id: string; code: string; name: string; cdregColumn: boolean; active: boolean }
export interface ProgramRow { id: string; name: string; active: boolean }
export interface AuthorityRow { ref: string; type: string; docNo: string; dateIssued: string; dateReceived: string; bankAccount: string; purpose: string; authorized: number; status: string; remitted: number; varianceFund: string; phpFx: number | null }
export interface AuthorityLineRow { id: string; ref: string; fund: string; amount: number; appliesCy: number }
export interface FiscalYearRow { year: number; status: 'OPEN' | 'CLOSED'; closedAt: Date | null; closedBy: string }

const fundRow = (r: typeof funds.$inferSelect): FundRow => ({
  id: r.id, name: r.name, category: r.category, station: r.station, defaultAuthorityType: r.defaultAuthorityType, homeAccount: r.homeAccount, active: r.active,
});
const authorityRow = (r: typeof authorities.$inferSelect): AuthorityRow => ({
  ref: r.ref, type: r.type, docNo: r.docNo, dateIssued: r.dateIssued, dateReceived: r.dateReceived, bankAccount: r.bankAccount, purpose: r.purpose,
  authorized: r.authorizedCents, status: r.status, remitted: r.remittedCents, varianceFund: r.varianceFund, phpFx: r.phpFx,
});
const lineRow = (r: typeof authorityLines.$inferSelect): AuthorityLineRow => ({ id: r.id, ref: r.ref, fund: r.fund, amount: r.amountCents, appliesCy: r.appliesCy });

/** How many rows of each kind name a value; a sub-account or account in use cannot be deleted. */
export interface Usage { [what: string]: number }
const total = (u: Usage) => Object.values(u).reduce((a, b) => a + b, 0);
export const isUnused = (u: Usage) => total(u) === 0;
async function count(db: Db, table: PgTable, where: SQL | undefined): Promise<number> {
  const [r] = await db.select({ n: sql<number>`count(*)` }).from(table).where(where);
  return Number(r?.n ?? 0);
}

// ---- bank accounts ----

const bankRow = (r: typeof bankAccounts.$inferSelect): BankAccountRow => ({ id: r.id, name: r.name, accountNo: r.accountNo, currency: r.currency, kind: r.kind });

export async function listBankAccounts(db: Db): Promise<BankAccountRow[]> {
  return (await db.select().from(bankAccounts).orderBy(asc(bankAccounts.sort), asc(bankAccounts.id))).map(bankRow);
}

export async function createBankAccount(db: Db, account: BankAccountRow, by: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(${bankAccounts.sort}), 0)` }).from(bankAccounts).where(ne(bankAccounts.kind, 'CASH'));
    await tx.insert(bankAccounts).values({ ...account, sort: Number(max) + 1 });
    await audit(tx, 'ACCOUNT', account.id, 'CREATE', by, null, account);
  });
}

/** The id is referenced by every ledger row, so it never changes; the rest can. */
export async function updateBankAccount(db: Db, id: string, change: Omit<BankAccountRow, 'id'>, by: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(bankAccounts).where(eq(bankAccounts.id, id)).limit(1);
    if (!before) throw new Error('missing account');
    await tx.update(bankAccounts).set(change).where(eq(bankAccounts.id, id));
    await audit(tx, 'ACCOUNT', id, 'EDIT', by, bankRow(before), { id, ...change });
  });
}

/** What still names a bank account. */
export async function bankAccountUsage(db: Db, id: string): Promise<Usage> {
  const [entries, statements, auths, homes] = await Promise.all([
    count(db, ledgerEntries, or(eq(ledgerEntries.fromAccount, id), eq(ledgerEntries.toAccount, id))),
    count(db, statementLines, eq(statementLines.account, id)),
    count(db, authorities, eq(authorities.bankAccount, id)),
    count(db, funds, eq(funds.homeAccount, id)),
  ]);
  return { 'ledger entries': entries, 'statement lines': statements, 'ADAs / ADLs': auths, 'sub-accounts (as home account)': homes };
}

export async function deleteBankAccount(db: Db, id: string, by: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(bankAccounts).where(eq(bankAccounts.id, id)).limit(1);
    if (!before) throw new Error('missing account');
    await tx.delete(bankAccounts).where(eq(bankAccounts.id, id));
    await audit(tx, 'ACCOUNT', id, 'DELETE', by, bankRow(before), null);
  });
}

// ---- sub-accounts ----

export async function listFunds(db: Db): Promise<FundRow[]> {
  return (await db.select().from(funds).orderBy(asc(funds.sort), asc(funds.id))).map(fundRow);
}

export async function createFund(db: Db, fund: FundRow, by: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(${funds.sort}), 0)` }).from(funds);
    await tx.insert(funds).values({ ...fund, sort: Number(max) + 10 });
    await audit(tx, 'FUND', fund.id, 'CREATE', by, null, fund);
  });
}

/** What still names a sub-account. */
export async function fundUsage(db: Db, id: string): Promise<Usage> {
  const [entries, lines, statements, hires, saved, auths] = await Promise.all([
    count(db, ledgerEntries, or(eq(ledgerEntries.fromFund, id), eq(ledgerEntries.toFund, id), eq(ledgerEntries.chargeFund, id))),
    count(db, authorityLines, eq(authorityLines.fund, id)),
    count(db, statementLines, eq(statementLines.fund, id)),
    count(db, localHires, eq(localHires.fund, id)),
    count(db, reports, eq(reports.fund, id)),
    count(db, authorities, eq(authorities.varianceFund, id)),
  ]);
  return {
    'ledger entries': entries, 'ADA / ADL lines': lines, 'statement lines': statements, 'local hires': hires, 'saved reports': saved,
    'ADAs (as the sub-account absorbing a shortfall)': auths,
  };
}

export async function deleteFund(db: Db, id: string, by: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(funds).where(eq(funds.id, id)).limit(1);
    if (!before) throw new Error('missing fund');
    await tx.delete(funds).where(eq(funds.id, id));
    await audit(tx, 'FUND', id, 'DELETE', by, fundRow(before), null);
  });
}

// ---- categories (UACS) and WFP programs ----

export async function listUacs(db: Db): Promise<UacsRow[]> {
  return (await db.select().from(uacs).orderBy(asc(uacs.id))).map((r) => ({ id: r.id, code: r.code, name: r.name, cdregColumn: r.cdregColumn, active: r.active }));
}

/** The next category id, UACS-011 style (AKSYON Fund columns keep their AF-0x ids). */
export async function nextUacsId(db: Db): Promise<string> {
  const rows = await db.select({ id: uacs.id }).from(uacs);
  const max = rows.reduce((m, r) => Math.max(m, Number(/^UACS-(\d+)$/.exec(r.id)?.[1] ?? 0)), 0);
  return `UACS-${String(max + 1).padStart(3, '0')}`;
}

export async function saveUacs(db: Db, row: UacsRow, by: string, isNew: boolean): Promise<void> {
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(uacs).where(eq(uacs.id, row.id)).limit(1);
    if (isNew) await tx.insert(uacs).values(row);
    else await tx.update(uacs).set({ code: row.code, name: row.name, cdregColumn: row.cdregColumn, active: row.active }).where(eq(uacs.id, row.id));
    await audit(tx, 'UACS', row.id, isNew ? 'CREATE' : 'EDIT', by, before ?? null, row);
  });
}

export async function uacsUsage(db: Db, id: string): Promise<number> {
  return count(db, ledgerEntries, eq(ledgerEntries.uacsId, id));
}

export async function deleteUacs(db: Db, id: string, by: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(uacs).where(eq(uacs.id, id)).limit(1);
    await tx.delete(uacs).where(eq(uacs.id, id));
    await audit(tx, 'UACS', id, 'DELETE', by, before ?? null, null);
  });
}

export async function listPrograms(db: Db): Promise<ProgramRow[]> {
  return (await db.select().from(programs).orderBy(asc(programs.id))).map((r) => ({ id: r.id, name: r.name, active: r.active }));
}

export async function nextProgramId(db: Db): Promise<string> {
  const rows = await db.select({ id: programs.id }).from(programs);
  const max = rows.reduce((m, r) => Math.max(m, Number(/^PRG-(\d+)$/.exec(r.id)?.[1] ?? 0)), 0);
  return `PRG-${String(max + 1).padStart(3, '0')}`;
}

export async function saveProgram(db: Db, row: ProgramRow, by: string, isNew: boolean): Promise<void> {
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(programs).where(eq(programs.id, row.id)).limit(1);
    if (isNew) await tx.insert(programs).values(row);
    else await tx.update(programs).set({ name: row.name, active: row.active }).where(eq(programs.id, row.id));
    await audit(tx, 'PROGRAM', row.id, isNew ? 'CREATE' : 'EDIT', by, before ?? null, row);
  });
}

export async function programUsage(db: Db, id: string): Promise<number> {
  return count(db, ledgerEntries, eq(ledgerEntries.programId, id));
}

export async function deleteProgram(db: Db, id: string, by: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(programs).where(eq(programs.id, id)).limit(1);
    await tx.delete(programs).where(eq(programs.id, id));
    await audit(tx, 'PROGRAM', id, 'DELETE', by, before ?? null, null);
  });
}

/** The id is referenced by ledger rows and authority lines, so it never changes; retire a sub-account with active = false. */
export async function updateFund(db: Db, id: string, change: Omit<FundRow, 'id'>, by: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(funds).where(eq(funds.id, id)).limit(1);
    if (!before) throw new Error('missing fund');
    await tx.update(funds).set(change).where(eq(funds.id, id));
    await audit(tx, 'FUND', id, 'EDIT', by, fundRow(before), { id, ...change });
  });
}

// ---- ADAs and ADLs ----

export async function listAuthorities(db: Db): Promise<{ authorities: AuthorityRow[]; lines: AuthorityLineRow[] }> {
  const [a, l] = await Promise.all([
    db.select().from(authorities).orderBy(desc(authorities.dateIssued), asc(authorities.ref)),
    db.select().from(authorityLines).orderBy(asc(authorityLines.ref), desc(authorityLines.appliesCy), asc(authorityLines.fund)),
  ]);
  return { authorities: a.map(authorityRow), lines: l.map(lineRow) };
}

export async function findAuthority(db: Db, ref: string): Promise<{ authority: AuthorityRow; lines: AuthorityLineRow[] } | null> {
  const [a] = await db.select().from(authorities).where(eq(authorities.ref, ref)).limit(1);
  if (!a) return null;
  const lines = await db.select().from(authorityLines).where(eq(authorityLines.ref, ref)).orderBy(desc(authorityLines.appliesCy), asc(authorityLines.fund));
  return { authority: authorityRow(a), lines: lines.map(lineRow) };
}

/** The next authority line id, AL-001 style. */
async function nextLineId(tx: Tx): Promise<string> {
  const rows = await tx.select({ id: authorityLines.id }).from(authorityLines);
  const max = rows.reduce((m, r) => Math.max(m, Number(/^AL-(\d+)$/.exec(r.id)?.[1] ?? 0)), 0);
  return `AL-${String(max + 1).padStart(3, '0')}`;
}

export async function createAuthority(db: Db, a: AuthorityRow, firstLine: Omit<AuthorityLineRow, 'id' | 'ref'> | null, by: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.insert(authorities).values({ ...a, authorizedCents: a.authorized, remittedCents: a.remitted, varianceFund: a.varianceFund, phpFx: a.phpFx });
    await audit(tx, 'AUTHORITY', a.ref, 'CREATE', by, null, a);
    if (firstLine) {
      const id = await nextLineId(tx);
      await tx.insert(authorityLines).values({ id, ref: a.ref, fund: firstLine.fund, amountCents: firstLine.amount, appliesCy: firstLine.appliesCy });
      await audit(tx, 'AUTHORITY', a.ref, 'ADD_LINE', by, null, { id, ...firstLine });
    }
  });
}

/** The ref is referenced by ledger rows, so it never changes. */
export async function updateAuthority(db: Db, ref: string, change: Omit<AuthorityRow, 'ref'>, by: string, reason: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(authorities).where(eq(authorities.ref, ref)).limit(1);
    if (!before) throw new Error('missing authority');
    // named one by one: two of the fields are stored under a different column name, and a stray key would be dropped
    await tx.update(authorities).set({
      type: change.type, docNo: change.docNo, dateIssued: change.dateIssued, dateReceived: change.dateReceived,
      bankAccount: change.bankAccount, purpose: change.purpose, status: change.status,
      authorizedCents: change.authorized, remittedCents: change.remitted, varianceFund: change.varianceFund,
      phpFx: change.phpFx,
    }).where(eq(authorities.ref, ref));
    await audit(tx, 'AUTHORITY', ref, 'EDIT', by, authorityRow(before), { ref, ...change }, reason);
  });
}

export async function addAuthorityLine(db: Db, ref: string, line: Omit<AuthorityLineRow, 'id' | 'ref'>, by: string, reason: string): Promise<void> {
  await db.transaction(async (tx) => {
    const id = await nextLineId(tx);
    await tx.insert(authorityLines).values({ id, ref, fund: line.fund, amountCents: line.amount, appliesCy: line.appliesCy });
    await audit(tx, 'AUTHORITY', ref, 'ADD_LINE', by, null, { id, ...line }, reason);
  });
}

export async function updateAuthorityLine(db: Db, id: string, line: Omit<AuthorityLineRow, 'id' | 'ref'>, by: string, reason: string): Promise<string> {
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(authorityLines).where(eq(authorityLines.id, id)).limit(1);
    if (!before) throw new Error('missing line');
    await tx.update(authorityLines).set({ fund: line.fund, amountCents: line.amount, appliesCy: line.appliesCy }).where(eq(authorityLines.id, id));
    await audit(tx, 'AUTHORITY', before.ref, 'EDIT_LINE', by, lineRow(before), { id, ref: before.ref, ...line }, reason);
    return before.ref;
  });
}

export async function deleteAuthorityLine(db: Db, id: string, by: string, reason: string): Promise<string> {
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(authorityLines).where(eq(authorityLines.id, id)).limit(1);
    if (!before) throw new Error('missing line');
    await tx.delete(authorityLines).where(eq(authorityLines.id, id));
    await audit(tx, 'AUTHORITY', before.ref, 'REMOVE_LINE', by, lineRow(before), null, reason);
    return before.ref;
  });
}

/** How many ledger rows name an authority — shown before its lines are changed. */
export async function entriesUsing(db: Db, ref: string): Promise<number> {
  const [r] = await db.select({ n: sql<number>`count(*)` }).from(ledgerEntries).where(eq(ledgerEntries.authorityRef, ref));
  return Number(r?.n ?? 0);
}

// ---- the post ----

export async function writePostSettings(db: Db, before: PostSettings, next: PostSettings, by: string, reason: string): Promise<void> {
  const value = (s: PostSettings, k: (typeof POST_SETTING_KEYS)[number]) => (s[k] === null ? '' : String(s[k]));
  await db.transaction(async (tx) => {
    for (const key of POST_SETTING_KEYS) {
      const v = value(next, key);
      await tx.insert(appSettings).values({ key, value: v, updatedBy: by })
        .onConflictDoUpdate({ target: appSettings.key, set: { value: v, updatedBy: by, updatedAt: new Date() } });
    }
    await audit(tx, 'POST', 'post', 'EDIT', by, before, next, reason);
  });
}

/** How many entries carry an amount in the local currency (relabelled if the currency code changes). */
export async function countLocalCurrencyEntries(db: Db): Promise<number> {
  const [r] = await db.select({ n: sql<number>`count(*)` }).from(ledgerEntries)
    .where(and(ne(ledgerEntries.status, 'VOID'), or(eq(ledgerEntries.currency, 'LOCAL'), eq(ledgerEntries.fromAccount, 'COH-LOCAL'), eq(ledgerEntries.toAccount, 'COH-LOCAL'))));
  return Number(r?.n ?? 0);
}

// ---- books years ----

// ---- locked liquidation months ----

export interface LiquidationMonthRow { month: string; status: 'LOCKED' | 'OPEN'; lockedAt: Date | null; lockedBy: string; reason: string }

export async function listLiquidationMonths(db: Db): Promise<LiquidationMonthRow[]> {
  return (await db.select().from(liquidationMonths).orderBy(desc(liquidationMonths.month))).map((r) => ({
    month: r.month, status: r.status === 'LOCKED' ? 'LOCKED' : 'OPEN', lockedAt: r.lockedAt, lockedBy: r.lockedBy, reason: r.reason,
  }));
}

/**
 * Locks or reopens a liquidation month. Locking does not stop a transaction being *dated* in that month — only
 * being *reported* in it (Labor Attaché, 12 Oct 2026).
 */
export async function setLiquidationMonthStatus(db: Db, month: string, status: 'LOCKED' | 'OPEN', by: string, reason: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(liquidationMonths).where(eq(liquidationMonths.month, month)).limit(1);
    const values = { status, lockedAt: status === 'LOCKED' ? new Date() : null, lockedBy: status === 'LOCKED' ? by : '', reason };
    if (before) await tx.update(liquidationMonths).set(values).where(eq(liquidationMonths.month, month));
    else await tx.insert(liquidationMonths).values({ month, ...values });
    await audit(tx, 'MONTH', month, status === 'LOCKED' ? 'LOCK' : 'UNLOCK', by, { status: before?.status ?? 'OPEN' }, { status }, reason);
  });
}

export async function listFiscalYears(db: Db): Promise<FiscalYearRow[]> {
  return (await db.select().from(fiscalYears).orderBy(desc(fiscalYears.year))).map((r) => ({
    year: r.year, status: r.status === 'CLOSED' ? 'CLOSED' : 'OPEN', closedAt: r.closedAt, closedBy: r.closedBy,
  }));
}

export async function setFiscalYearStatus(db: Db, year: number, status: 'OPEN' | 'CLOSED', by: string, reason: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(fiscalYears).where(eq(fiscalYears.year, year)).limit(1);
    const values = { status, closedAt: status === 'CLOSED' ? new Date() : null, closedBy: status === 'CLOSED' ? by : '' };
    if (before) await tx.update(fiscalYears).set(values).where(eq(fiscalYears.year, year));
    else await tx.insert(fiscalYears).values({ year, ...values });
    await audit(tx, 'YEAR', String(year), status === 'CLOSED' ? 'CLOSE' : 'REOPEN', by, { status: before?.status ?? 'OPEN' }, { status }, reason);
  });
}

// ---- backup ----

/** Everything needed to rebuild the books and the app's own settings, as plain rows. */
export async function exportEverything(db: Db) {
  const [e, s, a, l, f, b, y, r, n, u, p, au] = await Promise.all([
    db.select().from(ledgerEntries).orderBy(asc(ledgerEntries.date), asc(ledgerEntries.id)),
    db.select().from(statementLines).orderBy(asc(statementLines.account), asc(statementLines.date), asc(statementLines.id)),
    db.select().from(authorities).orderBy(asc(authorities.ref)),
    db.select().from(authorityLines).orderBy(asc(authorityLines.id)),
    db.select().from(funds).orderBy(asc(funds.id)),
    db.select().from(bankAccounts).orderBy(asc(bankAccounts.id)),
    db.select().from(fiscalYears),
    db.select().from(reports),
    db.select().from(appSettings),
    db.select().from(appUsers),
    db.select().from(payors),
    db.select().from(auditLog),
  ]);
  return {
    ledgerEntries: e, statementLines: s, authorities: a, authorityLines: l, funds: f, bankAccounts: b, fiscalYears: y,
    reports: r, settings: n, users: u, payors: p, auditLog: au,
  };
}
