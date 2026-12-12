/** Moves the books between the database and the engine's shapes. */
import { asc, inArray, sql } from 'drizzle-orm';
import type { Books, EntryStatus, LedgerEntry, StatementLine, TxnType } from '../engine/types';
import { booksOpenYearOf, POST_SETTING_KEYS, postSettingsFrom, timeZoneOf, todayIn, type PostSettings } from '../post';
import type { Db } from './client';
import * as t from './schema';

export const rowToEntry = (r: typeof t.ledgerEntries.$inferSelect): LedgerEntry => ({
  id: r.id, date: r.date, month: r.month, type: r.type as TxnType, status: r.status as EntryStatus,
  authorityRef: r.authorityRef, fromFund: r.fromFund, fromAccount: r.fromAccount, toFund: r.toFund, toAccount: r.toAccount,
  chargeFund: r.chargeFund, currency: r.currency === 'LOCAL' ? 'LOCAL' : 'USD', amount: r.amountCents, fxRate: r.fxRate,
  usd: r.usdCents, local: r.localCents, orNo: r.orNo, payee: r.payee, particulars: r.particulars, ofwBeneficiary: r.ofwBeneficiary,
  uacsId: r.uacsId, programId: r.programId, docRef: r.docRef, stmtLineId: r.stmtLineId, notes: r.notes,
  payor: r.payor, paid: r.paid, classification: r.classification, subclassification: r.subclassification,
  stamp: r.stamp === 'PINNED' ? 'PINNED' : r.stamp === 'UNASSIGNED' ? 'UNASSIGNED' : 'AUTO',
});

export const entryToRow = (e: LedgerEntry) => ({
  payor: e.payor ?? '', paid: e.paid ?? true, classification: e.classification ?? '', subclassification: e.subclassification ?? '',
  stamp: e.stamp ?? 'AUTO',
  id: e.id, date: e.date, month: e.month, type: e.type, status: e.status, authorityRef: e.authorityRef, fromFund: e.fromFund,
  fromAccount: e.fromAccount, toFund: e.toFund, toAccount: e.toAccount, chargeFund: e.chargeFund, currency: e.currency,
  amountCents: e.amount, fxRate: e.fxRate, usdCents: e.usd, localCents: e.local, orNo: e.orNo, payee: e.payee,
  particulars: e.particulars, ofwBeneficiary: e.ofwBeneficiary, uacsId: e.uacsId, programId: e.programId, docRef: e.docRef,
  stmtLineId: e.stmtLineId, notes: e.notes,
});

export const rowToStatement = (r: typeof t.statementLines.$inferSelect): StatementLine => ({
  id: r.id, account: r.account, date: r.date, description: r.description, debit: r.debitCents, credit: r.creditCents,
  runningBalance: r.runningBalanceCents, isSplit: r.isSplit, fund: r.fund, authorityRef: r.authorityRef, type: r.type,
  matchedLedgerIds: r.matchedLedgerIds,
});

export const statementToRow = (s: StatementLine) => ({
  id: s.id, account: s.account, date: s.date, description: s.description, debitCents: s.debit, creditCents: s.credit,
  runningBalanceCents: s.runningBalance, isSplit: s.isSplit, fund: s.fund, authorityRef: s.authorityRef, type: s.type,
  matchedLedgerIds: s.matchedLedgerIds,
});

export async function loadBooks(db: Db): Promise<Books> {
  const [entries, statements, authorities, lines, funds, uacs, accounts, controlTotals, liquidations, programs, locked, post] = await Promise.all([
    db.select().from(t.ledgerEntries).orderBy(asc(t.ledgerEntries.date), asc(t.ledgerEntries.id)),
    db.select().from(t.statementLines).orderBy(asc(t.statementLines.account), asc(t.statementLines.date), asc(t.statementLines.id)),
    db.select().from(t.authorities).orderBy(asc(t.authorities.ref)),
    db.select().from(t.authorityLines).orderBy(asc(t.authorityLines.id)),
    db.select().from(t.funds).orderBy(asc(t.funds.sort), asc(t.funds.id)),
    db.select().from(t.uacs).orderBy(asc(t.uacs.id)),
    db.select().from(t.bankAccounts).orderBy(asc(t.bankAccounts.sort), asc(t.bankAccounts.id)),
    db.select().from(t.controlTotals),
    db.select().from(t.liquidations),
    db.select().from(t.programs).orderBy(asc(t.programs.id)),
    db.select().from(t.liquidationMonths).orderBy(asc(t.liquidationMonths.month)),
    readPostSettings(db),
  ]);
  return {
    entries: entries.map(rowToEntry),
    statements: statements.map(rowToStatement),
    authorities: authorities.map((r) => ({
      ref: r.ref, type: r.type, docNo: r.docNo, dateIssued: r.dateIssued, dateReceived: r.dateReceived, bankAccount: r.bankAccount,
      purpose: r.purpose, authorized: r.authorizedCents, status: r.status,
    })),
    lines: lines.map((r) => ({ id: r.id, ref: r.ref, fund: r.fund, amount: r.amountCents, appliesCy: r.appliesCy })),
    funds: funds.map((r) => ({ id: r.id, name: r.name, category: r.category, authorityType: r.defaultAuthorityType, homeAccount: r.homeAccount, active: r.active })),
    uacs: uacs.map((r) => ({ id: r.id, code: r.code, name: r.name, cdregColumn: r.cdregColumn, active: r.active })),
    accounts: accounts.map((r) => ({ id: r.id, name: r.name, accountNo: r.accountNo, currency: r.currency, kind: r.kind })),
    controlTotals: controlTotals.map((r) => ({ fund: r.fund, type: r.type, cy: r.cy, expected: r.expectedCents, source: r.source })),
    liquidations: liquidations.map((r) => ({ id: r.id, ref: r.ref, amountUsd: r.amountUsdCents, status: r.status })),
    programs: programs.map((r) => ({ id: r.id, name: r.name, active: r.active })),
    lockedMonths: locked.filter((r) => r.status === 'LOCKED').map((r) => r.month),
    // entries are read in date order, so the first is the earliest
    opensCy: booksOpenYearOf(post, entries[0]?.date, todayIn(timeZoneOf(post))),
    localCurrency: post.localCurrency,
  };
}

/** The post's settings (Settings → Post & currency); blanks where nothing has been set yet. */
export async function readPostSettings(db: Db): Promise<PostSettings> {
  const rows = await db.select().from(t.appSettings).where(inArray(t.appSettings.key, [...POST_SETTING_KEYS]));
  return postSettingsFrom(Object.fromEntries(rows.map((r) => [r.key, r.value])));
}

/** Every table `loadBooks` reads. A table added there must be added here, or a change to it will not be noticed. */
const BOOK_TABLES = [
  'ledger_entries', 'statement_lines', 'authorities', 'authority_lines', 'funds', 'uacs', 'bank_accounts', 'control_totals',
  'liquidations', 'programs', 'liquidation_months', 'app_settings',
] as const;

/**
 * A fingerprint of the books: for each table, how many rows it has and the sum of their `xmin` — the id of the
 * transaction that last wrote each row, which Postgres keeps on every row. An insert or an update gives a row a
 * new xmin and a delete changes the count, so the fingerprint moves on any change at all, whoever made it: the
 * app, a script, or SQL typed into the database console. It reads no column data, so it is one small round trip.
 */
export async function booksStamp(db: Db): Promise<string> {
  const parts = BOOK_TABLES.map((name) => `(select count(*)::text || ':' || coalesce(sum(xmin::text::bigint), 0)::text from "${name}")`);
  const result = await db.execute(sql.raw(`select ${parts.join(` || '|' || `)} as stamp`));
  const rows = (Array.isArray(result) ? result : (result as { rows?: unknown[] }).rows ?? []) as { stamp?: string }[];
  const stamp = rows[0]?.stamp;
  if (!stamp) throw new Error('Could not read the fingerprint of the books.');
  return stamp;
}

let held: { stamp: string; books: Promise<Books> } | null = null;

/**
 * The books for reading, kept in memory between page loads (Labor Attaché, 3 Dec 2026). Loading them means reading
 * every ledger entry, bank line and authority — eleven queries — and every page did that on every click. Now each
 * request asks only for the fingerprint, and reloads only when it has moved. Nothing can be stale: a change made
 * anywhere moves the fingerprint, so there is no timer and no refresh button to remember.
 *
 * Kept per server instance, so a cold start still loads once. The arrays are frozen: this one copy is shared by
 * every request, and code that sorted or pushed onto it in place would corrupt the books for everyone after it.
 * A failed load is not kept. Code that is about to write uses `loadBooks` and reads the database directly.
 */
export async function loadBooksCached(db: Db): Promise<Books> {
  const stamp = await booksStamp(db);
  if (held?.stamp !== stamp) {
    const books = loadBooks(db).then((b) => {
      for (const v of Object.values(b)) if (Array.isArray(v)) Object.freeze(v);
      return Object.freeze(b);
    });
    const mine = { stamp, books };
    held = mine;
    books.catch(() => { if (held === mine) held = null; });
  }
  return held.books;
}
