import { formatCents, type Cents } from './money';
import type { Books, LedgerEntry, StatementLine } from './types';

/** Filters on the Ledgers page. Every field is optional; blank means "any". */
export interface LedgerFilter {
  /** free text: id, particulars, payee, OR no., document ref, notes, beneficiary, authority, UACS, or an amount */
  q?: string;
  /** bank or cash account on either side */
  account?: string;
  /** sub-account on either side, or the one a payment is charged to */
  fund?: string;
  authority?: string;
  /** liquidation month, yyyy-mm */
  month?: string;
  type?: string;
  status?: string;
  /** "1" to show only payments still waiting for an authority */
  unassigned?: string;
}

export const LEDGER_FILTER_KEYS = ['q', 'account', 'fund', 'authority', 'month', 'type', 'status', 'unassigned'] as const;

const searchable = (e: LedgerEntry): string[] => [
  e.id, e.particulars, e.payee, e.orNo, e.docRef, e.notes, e.ofwBeneficiary, e.authorityRef, e.uacsId,
  formatCents(e.amount, { parens: false }), (e.amount / 100).toFixed(2), formatCents(e.usd, { parens: false }), (e.usd / 100).toFixed(2),
];

/** Entries matching every filter, newest first (same date: highest id first). */
export function filterEntries(entries: readonly LedgerEntry[], f: LedgerFilter): LedgerEntry[] {
  const q = f.q?.trim().toLowerCase();
  return entries
    .filter((e) =>
      (!f.account || e.fromAccount === f.account || e.toAccount === f.account) &&
      (!f.fund || e.fromFund === f.fund || e.toFund === f.fund || e.chargeFund === f.fund) &&
      (!f.authority || e.authorityRef === f.authority) &&
      (!f.month || e.month === f.month) &&
      (!f.type || e.type === f.type) &&
      (!f.status || e.status === f.status) &&
      (f.unassigned !== '1' || e.stamp === 'UNASSIGNED') &&
      (!q || searchable(e).some((s) => s.toLowerCase().includes(q))))
    .sort((a, b) => (a.date === b.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date)));
}

export const LEDGER_SORTS = ['date', 'payee', 'amount', 'authority'] as const;
export type LedgerSort = (typeof LEDGER_SORTS)[number];
/** How each column reads best on first click: dates and amounts biggest first, names A to Z. */
export const LEDGER_SORT_DESC: Readonly<Record<LedgerSort, boolean>> = { date: true, payee: false, amount: true, authority: false };
export const isLedgerSort = (s: string): s is LedgerSort => (LEDGER_SORTS as readonly string[]).includes(s);

/**
 * Entries in the order a column was clicked (Labor Attaché, 2 Dec 2026). They arrive newest first from
 * `filterEntries`, and that order is kept inside each payee or authority. Amounts compare by USD value so local and
 * USD rows sort against each other. A blank payee or authority goes last whichever way the column points.
 */
export function sortEntries(rows: readonly LedgerEntry[], sort: LedgerSort = 'date', desc: boolean = LEDGER_SORT_DESC[sort]): LedgerEntry[] {
  if (sort === 'date') return desc ? [...rows] : [...rows].reverse();
  const text = (e: LedgerEntry) => (sort === 'payee' ? e.payee : e.authorityRef).trim().toLowerCase();
  return rows.map((e, i) => ({ e, i })).sort((a, b) => {
    if (sort === 'amount') {
      if (a.e.usd !== b.e.usd) return (a.e.usd < b.e.usd ? -1 : 1) * (desc ? -1 : 1);
      return a.i - b.i;
    }
    const ka = text(a.e);
    const kb = text(b.e);
    if (!ka !== !kb) return ka ? -1 : 1;
    if (ka !== kb) return (ka < kb ? -1 : 1) * (desc ? -1 : 1);
    return a.i - b.i;
  }).map((x) => x.e);
}

/**
 * USD into and out of the filtered account and/or sub-account, POSTED entries only. A payment charged to the
 * sub-account but posted on another (VF-POOL payments from the VF Collection Fund) counts as out. Null when neither filter is set.
 */
export function entriesMovement(entries: readonly LedgerEntry[], f: Pick<LedgerFilter, 'account' | 'fund'>): { in: Cents; out: Cents } | null {
  if (!f.account && !f.fund) return null;
  const side = (fund: string, account: string) => (!f.account || account === f.account) && (!f.fund || fund === f.fund);
  let into = 0;
  let out = 0;
  for (const e of entries) {
    if (e.status !== 'POSTED') continue;
    const toSide = side(e.toFund, e.toAccount);
    const fromSide = side(e.fromFund, e.fromAccount) || (!!f.fund && e.chargeFund === f.fund && e.fromFund !== f.fund && e.toFund !== f.fund && (!f.account || e.fromAccount === f.account));
    if (toSide && !fromSide) into += e.usd;
    else if (fromSide && !toSide) out += e.usd;
  }
  return { in: into, out };
}

export interface LedgerFilterOptions {
  accounts: string[];
  funds: { id: string; name: string }[];
  authorities: string[];
  /** newest first */
  months: string[];
  types: string[];
  statuses: string[];
}

export function ledgerFilterOptions(books: Books): LedgerFilterOptions {
  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort();
  return {
    accounts: uniq(books.entries.flatMap((e) => [e.fromAccount, e.toAccount])).filter((a) => a !== 'EXTERNAL'),
    funds: books.funds.map((f) => ({ id: f.id, name: f.name })).sort((a, b) => a.name.localeCompare(b.name)),
    authorities: uniq(books.entries.map((e) => e.authorityRef)),
    months: uniq(books.entries.map((e) => e.month)).reverse(),
    types: uniq(books.entries.map((e) => e.type)),
    statuses: uniq(books.entries.map((e) => e.status)),
  };
}

export type MatchState = 'MATCHED' | 'UNMATCHED' | 'DIFFERENCE';

export interface StatementMatch {
  line: StatementLine;
  /** credit − debit, USD cents */
  amount: Cents;
  /** the POSTED Ledger rows carrying this line (stmtLineId) */
  entries: LedgerEntry[];
  /** what those rows move on the line's account — the same sum C5 checks */
  posted: Cents;
  state: MatchState;
}

/** Every statement line with the Ledger rows that post it, newest first (rulebook C5). */
export function statementMatches(books: Books, f: { account?: string; month?: string; state?: string } = {}): StatementMatch[] {
  const byLine = new Map<string, LedgerEntry[]>();
  for (const e of books.entries) {
    if (e.status !== 'POSTED' || !e.stmtLineId) continue;
    byLine.set(e.stmtLineId, [...(byLine.get(e.stmtLineId) ?? []), e]);
  }
  return books.statements
    .filter((s) => (!f.account || s.account === f.account) && (!f.month || s.date.startsWith(f.month)))
    .map((line) => {
      const entries = byLine.get(line.id) ?? [];
      const amount = line.credit - line.debit;
      const posted = entries.reduce((a, e) => a + (e.toAccount === line.account ? e.usd : 0) - (e.fromAccount === line.account ? e.usd : 0), 0);
      const state: MatchState = !entries.length ? 'UNMATCHED' : posted === amount ? 'MATCHED' : 'DIFFERENCE';
      return { line, amount, entries, posted, state };
    })
    .filter((m) => !f.state || m.state === f.state)
    .sort((a, b) => (a.line.date === b.line.date ? b.line.id.localeCompare(a.line.id) : b.line.date.localeCompare(a.line.date)));
}

/** One entry with its statement line and the other rows posting the same line. */
export function entryDetail(books: Books, id: string): { entry: LedgerEntry; statement: StatementLine | null; siblings: LedgerEntry[] } | null {
  const entry = books.entries.find((e) => e.id === id);
  if (!entry) return null;
  const statement = entry.stmtLineId ? books.statements.find((s) => s.id === entry.stmtLineId) ?? null : null;
  const siblings = entry.stmtLineId ? books.entries.filter((e) => e.stmtLineId === entry.stmtLineId && e.id !== entry.id) : [];
  return { entry, statement, siblings };
}
