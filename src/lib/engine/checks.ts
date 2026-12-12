import type { Cents } from './money';
import { accountBalance, subAccountBalances, unassignedMoney } from './balances';
import { authorityStatus, type AuthorityStatus } from './authorities';
import { bankAccounts, isCash, isVfBank, lastDayOf, monthRange } from './ledger';
import { VF_POOL, type Books } from './types';

export type CheckStatus = 'PASS' | 'FAIL' | 'INFO';

export interface CheckItem {
  label: string;
  expected?: Cents;
  actual?: Cents;
  difference?: Cents;
  note?: string;
}

export interface CheckResult {
  id: string;
  name: string;
  status: CheckStatus;
  items: CheckItem[];
}

const result = (id: string, name: string, items: CheckItem[], infoOnly = false): CheckResult => ({
  id, name, items, status: items.length === 0 ? 'PASS' : infoOnly ? 'INFO' : 'FAIL',
});

/** C1 — Ledger balance of each bank account at every statement month-end = the statement's running balance. */
export function checkBankTie(books: Books): CheckResult {
  const items: CheckItem[] = [];
  for (const account of bankAccounts(books)) {
    const lines = books.statements.filter((s) => s.account === account && s.runningBalance !== null);
    if (!lines.length) continue;
    const dates = lines.map((s) => s.date).sort();
    for (const m of monthRange(dates[0].slice(0, 7), dates[dates.length - 1].slice(0, 7))) {
      const last = lastDayOf(m);
      const inMonth = lines.filter((s) => s.date <= last).sort((a, b) => (`${a.date}|${a.id}` < `${b.date}|${b.id}` ? -1 : 1));
      const expected = inMonth[inMonth.length - 1].runningBalance!;
      const actual = accountBalance(books.entries, account, last);
      if (actual !== expected) items.push({ label: `${account} ${m}`, expected, actual, difference: actual - expected });
    }
  }
  return result('C1', 'Bank tie at every month-end', items);
}

/** C2 — every movement in or out of a bank or cash pool names its sub-account (so sub-accounts sum to the account). */
export function checkSubAccountsNamed(books: Books): CheckResult {
  return result('C2', 'Sub-accounts sum to the account (no money without a sub-account)',
    unassignedMoney(books.entries).map((e) => ({ label: e.id, actual: e.usd, note: `${e.type} ${e.fromFund}@${e.fromAccount} -> ${e.toFund}@${e.toAccount}` })));
}

/**
 * C3 — real cross-ties (the per-authority identity holds by construction, so it proves nothing):
 *  (a) Σ cash on hand of a sub-account's authorities = the sub-account's cash (USD, local currency at lot rates);
 *  (b) Σ unwithdrawn of a sub-account's OPEN ADAs = its balance in the Regular Fund.
 */
export function checkAuthorityCrossTies(books: Books, statuses: readonly AuthorityStatus[] = authorityStatus(books)): CheckResult {
  const items: CheckItem[] = [];
  const subs = new Map(subAccountBalances(books).map((s) => [s.fund, s]));
  const byFund = new Map<string, AuthorityStatus[]>();
  for (const s of statuses) byFund.set(s.fund, [...(byFund.get(s.fund) ?? []), s]);
  for (const [fund, list] of byFund) {
    const sub = subs.get(fund);
    if (!fund || !sub) continue;
    const cash = list.reduce((a, s) => a + s.cashOnHand, 0);
    if (cash !== sub.cash) items.push({ label: `${fund} cash`, expected: sub.cash, actual: cash, difference: cash - sub.cash, note: 'Σ authority cash on hand vs cash held' });
    const adas = list.filter((s) => s.type === 'ADA');
    if (adas.length) {
      const unwithdrawn = adas.filter((s) => s.status === 'OPEN').reduce((a, s) => a + s.unwithdrawn, 0);
      if (unwithdrawn !== sub.inRegular) items.push({ label: `${fund} Regular Fund`, expected: sub.inRegular, actual: unwithdrawn, difference: unwithdrawn - sub.inRegular, note: 'Σ open ADA unwithdrawn vs balance in the Regular Fund' });
    }
  }
  return result('C3', 'Authorities tie to the money held', items);
}

/** C4 — Σ in-scope AuthorityLines per fund / type / year = the control totals. */
export function checkControlTotals(books: Books): CheckResult {
  const items: CheckItem[] = [];
  const type = new Map(books.authorities.map((a) => [a.ref, a]));
  for (const t of books.controlTotals) {
    const actual = books.lines
      .filter((l) => l.fund === t.fund && l.appliesCy === t.cy && type.get(l.ref)?.type === t.type && type.get(l.ref)?.status !== 'SUPERSEDED')
      .reduce((a, l) => a + l.amount, 0);
    if (actual !== t.expected) items.push({ label: `${t.fund} ${t.type} ${t.cy}`, expected: t.expected, actual, difference: actual - t.expected });
  }
  return result('C4', 'Control totals', items);
}

/** C5 — every statement line is posted: the Ledger rows carrying it move exactly the line's amount, and its links exist. */
export function checkStatementCoverage(books: Books): CheckResult {
  const items: CheckItem[] = [];
  const ids = new Set(books.entries.map((e) => e.id));
  const signed = new Map<string, Cents>();
  for (const e of books.entries) {
    if (e.status !== 'POSTED' || !e.stmtLineId) continue;
    const line = books.statements.find((s) => s.id === e.stmtLineId);
    if (!line) { items.push({ label: e.id, note: `points to a statement line that does not exist: ${e.stmtLineId}` }); continue; }
    const v = (e.toAccount === line.account ? e.usd : 0) - (e.fromAccount === line.account ? e.usd : 0);
    signed.set(line.id, (signed.get(line.id) ?? 0) + v);
  }
  for (const s of books.statements) {
    const expected = s.credit - s.debit;
    const actual = signed.get(s.id) ?? 0;
    if (actual !== expected) items.push({ label: s.id, expected, actual, difference: actual - expected, note: s.description });
    for (const id of s.matchedLedgerIds) if (!ids.has(id)) items.push({ label: s.id, note: `linked to a Ledger row that does not exist: ${id}` });
  }
  return result('C5', 'Every statement line posted', items);
}

/**
 * Cents of FX rounding tolerated on local-currency figures: each local line is converted once, so a fully spent
 * local lot can be left with a few cents.
 */
export const FX_ROUNDING_TOLERANCE: Cents = 5;

/**
 * C6 — authorities drawn or spent beyond their in-scope amount, or with negative cash on hand.
 *
 * A CLOSED or LIQUIDATED authority is checked too. The derived close above only fires at unwithdrawn = 0, so an
 * overdrawn ADL stays OPEN on its own — but an authority closed by hand in Settings keeps that status, and a bank
 * charge or remittance variance posted against it afterwards pushes it past its in-scope amount with nothing said.
 * That is the case we most want to see, so status no longer excuses an overdraw (12 Nov 2026). SUPERSEDED is skipped:
 * it has been replaced by another authority and its lines are already out of the control totals.
 */
export function checkOverdraws(statuses: readonly AuthorityStatus[]): CheckResult {
  const items: CheckItem[] = [];
  for (const s of statuses) {
    if (s.status === 'SUPERSEDED') continue;
    const closed = s.status === 'OPEN' ? '' : ` (${s.status.toLowerCase()})`;
    if (s.unwithdrawn < 0)
      items.push({ label: `${s.ref} overdrawn${closed}`, expected: s.inScope, actual: s.withdrawn + s.paidBank, difference: s.unwithdrawn, note: `${s.fund} — drawn and paid beyond the authority` });
    if (s.cashOnHand < -FX_ROUNDING_TOLERANCE) items.push({ label: `${s.ref} negative cash${closed}`, actual: s.cashOnHand, note: s.fund });
  }
  return result('C6', 'Overdrawn authorities and negative cash', items, true);
}

/** C19 — no withdrawal without authority: every debit of the VF Collection Fund carries its ADL / special authorization. */
export function checkVfAuthority(books: Books): CheckResult {
  return result('C19', 'Every VF Collection Fund debit has an authority',
    books.entries
      .filter((e) => e.status === 'POSTED' && isVfBank(books, e.fromAccount) && e.type !== 'OPENING_BALANCE' && !e.authorityRef)
      .map((e) => ({ label: e.id, actual: e.usd, note: `${e.type} ${e.date} ${e.particulars}`.trim() })));
}

/**
 * C20 — a cash withdrawal from the VF Collection Fund is drawn on the pool, not on a sub-account.
 *
 * Money in the VF Collection Fund is VF-POOL's until it is drawn: an ADL is a claim on that money, not ownership of
 * it. Naming the sub-account as the source asserts it held a VF balance it never had, which opens a bank row for it
 * on the CDRec and drives that row negative — so the summary reads minus the balance the table shows.
 */
export function checkVfWithdrawalSource(books: Books): CheckResult {
  return result('C20', 'VF Collection Fund withdrawals are drawn on the pool',
    books.entries
      .filter((e) => e.status === 'POSTED' && e.type === 'WITHDRAWAL' && isVfBank(books, e.fromAccount) && isCash(e.toAccount) && e.fromFund !== VF_POOL)
      .map((e) => ({
        label: e.id,
        actual: e.usd,
        note: `${e.date} drawn on ${e.fromFund} rather than VF-POOL (${e.authorityRef || 'no authority'})`,
      })));
}

/**
 * C9 — payments recorded before the cash that funded them, waiting for an authority. Staff may always record a
 * payment, even with nothing on hand (Labor Attaché, 10 Nov 2026): the row is saved with no authority and a
 * stand-in rate, and listed here until one is assigned — by re-stamping the month once the withdrawal lands, or by
 * naming it on the entry. Information, not a failure: the payment really happened.
 */
export function checkUnassigned(books: Books): CheckResult {
  return result('C9', 'Payments waiting for an authority',
    books.entries
      .filter((e) => e.status !== 'VOID' && e.stamp === 'UNASSIGNED')
      .map((e) => ({ label: e.id, actual: e.usd, note: `${e.date} ${e.chargeFund || e.fromFund} ${e.payee || e.particulars}`.trim() })),
    true);
}

export function runChecks(books: Books): CheckResult[] {
  const statuses = authorityStatus(books);
  return [
    checkBankTie(books),
    checkSubAccountsNamed(books),
    checkAuthorityCrossTies(books, statuses),
    checkControlTotals(books),
    checkStatementCoverage(books),
    checkOverdraws(statuses),
    checkVfAuthority(books),
    checkVfWithdrawalSource(books),
    checkUnassigned(books),
  ];
}
