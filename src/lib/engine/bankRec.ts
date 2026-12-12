import type { Cents } from './money';
import { fundCategory } from './funds';
import { lastDayOf, monthRange } from './ledger';
import { FUND_CATEGORIES, type Books } from './types';

/**
 * Row order in the grid: the maintaining balance first, then MOOE, AKSYON Fund, local hire and the other
 * sub-accounts (by name within each), and adjustment / interest last.
 */
function bankRecRank(books: Pick<Books, 'funds'>, fund: string): number {
  if (fund === 'MAINT') return 0;
  if (fund === 'INT-ADJ') return 98;
  const f = books.funds.find((x) => x.id === fund);
  return f ? 1 + FUND_CATEGORIES.indexOf(fundCategory(f)) : 97;
}

export interface BankRecRow {
  fund: string;
  name: string;
  opening: Cents;
  deposits: Cents[];
  withdrawals: Cents[];
  balance: Cents;
}

export interface BankRecMatrix {
  account: string;
  year: string;
  months: string[];
  rows: BankRecRow[];
  starting: Cents[];
  /** the office's Subtotal in the Deposit column includes the starting balance */
  depositSubtotal: Cents[];
  withdrawalSubtotal: Cents[];
  ending: Cents[];
  /** the statement's running balance on the last line of each month */
  bank: (Cents | null)[];
  difference: (Cents | null)[];
}

/**
 * The office's bank reconciliation grid (§9), from 1 January to `month`: per sub-account, the opening balance,
 * then deposits and withdrawals per month (transaction dates); starting = last month's ending; ending vs the
 * statement's month-end balance. The book carries interest and taxes.
 */
export function bankRecMatrix(books: Books, account: string, month: string): BankRecMatrix {
  const year = month.slice(0, 4);
  const months = monthRange(`${year}-01`, month);
  const rows = new Map<string, BankRecRow>();
  const get = (fund: string): BankRecRow => {
    let r = rows.get(fund);
    if (!r) {
      r = { fund, name: books.funds.find((f) => f.id === fund)?.name ?? fund, opening: 0, deposits: months.map(() => 0), withdrawals: months.map(() => 0), balance: 0 };
      rows.set(fund, r);
    }
    return r;
  };
  for (const e of books.entries) {
    if (e.status !== 'POSTED') continue;
    const toHere = e.toAccount === account;
    const fromHere = e.fromAccount === account;
    if (!toHere && !fromHere) continue;
    const opening = e.type === 'OPENING_BALANCE' || e.date < `${year}-01-01`;
    const i = months.indexOf(e.date.slice(0, 7));
    if (!opening && i < 0) continue;
    if (toHere) { const r = get(e.toFund); if (opening) r.opening += e.usd; else r.deposits[i] += e.usd; }
    if (fromHere) { const r = get(e.fromFund); if (opening) r.opening -= e.usd; else r.withdrawals[i] += e.usd; }
  }
  const rank = (fund: string) => bankRecRank(books, fund);
  const list = [...rows.values()]
    .filter((r) => r.opening !== 0 || r.deposits.some(Boolean) || r.withdrawals.some(Boolean))
    .sort((a, b) => rank(a.fund) - rank(b.fund) || (a.name < b.name ? -1 : 1));
  for (const r of list) r.balance = r.opening + r.deposits.reduce((a, b) => a + b, 0) - r.withdrawals.reduce((a, b) => a + b, 0);

  const starting: Cents[] = [];
  const depositSubtotal: Cents[] = [];
  const withdrawalSubtotal: Cents[] = [];
  const ending: Cents[] = [];
  const bank: (Cents | null)[] = [];
  const difference: (Cents | null)[] = [];
  months.forEach((m, i) => {
    starting.push(i === 0 ? list.reduce((a, r) => a + r.opening, 0) : ending[i - 1]);
    depositSubtotal.push(starting[i] + list.reduce((a, r) => a + r.deposits[i], 0));
    withdrawalSubtotal.push(list.reduce((a, r) => a + r.withdrawals[i], 0));
    ending.push(depositSubtotal[i] - withdrawalSubtotal[i]);
    const last = lastDayOf(m);
    let best: { key: string; balance: Cents } | null = null;
    for (const s of books.statements) {
      if (s.account !== account || s.runningBalance === null || s.date > last) continue;
      const key = `${s.date}|${s.id}`;
      if (!best || key > best.key) best = { key, balance: s.runningBalance };
    }
    bank.push(best ? best.balance : null);
    difference.push(best ? ending[i] - best.balance : null);
  });
  return { account, year, months, rows: list, starting, depositSubtotal, withdrawalSubtotal, ending, bank, difference };
}
