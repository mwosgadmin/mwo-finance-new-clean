import type { Cents } from './money';
import { bankKind, isBank, isCash } from './ledger';
import type { Books, LedgerEntry } from './types';

export interface PoolBalance {
  usd: Cents;
  local: Cents;
}

/**
 * Balance of every fund @ account from POSTED entries, optionally through a date (inclusive).
 * Opening balances always count. Key: "FUND@ACCOUNT".
 */
export function poolBalances(entries: readonly LedgerEntry[], through?: string): Map<string, PoolBalance> {
  const out = new Map<string, PoolBalance>();
  const add = (fund: string, account: string, usd: Cents, local: Cents) => {
    if (!account || account === 'EXTERNAL') return;
    const key = `${fund}@${account}`;
    const p = out.get(key) ?? { usd: 0, local: 0 };
    p.usd += usd;
    p.local += local;
    out.set(key, p);
  };
  for (const e of entries) {
    if (e.status !== 'POSTED') continue;
    if (through && e.type !== 'OPENING_BALANCE' && e.date > through) continue;
    const local = e.local ?? 0;
    add(e.toFund, e.toAccount, e.usd, local);
    add(e.fromFund, e.fromAccount, -e.usd, -local);
  }
  return out;
}

/** USD balance of one account (or several, summed) across all funds. */
export function accountBalance(entries: readonly LedgerEntry[], account: string | readonly string[], through?: string): Cents {
  const accounts = new Set(typeof account === 'string' ? [account] : account);
  let total = 0;
  for (const [key, p] of poolBalances(entries, through)) if (accounts.has(key.slice(key.indexOf('@') + 1))) total += p.usd;
  return total;
}

export interface SubAccountBalance {
  fund: string;
  name: string;
  /** in the post's VF Collection Fund bank account(s) */
  inVf: Cents;
  /** in the post's Regular Fund bank account(s) */
  inRegular: Cents;
  cohUsd: Cents;
  cohLocal: Cents; // native local currency
  cohLocalUsd: Cents; // local cash at the rates of the withdrawals it came from
  /** all cash held, USD equivalent */
  cash: Cents;
  /** bank + cash */
  total: Cents;
}

export function subAccountBalances(books: Books, through?: string): SubAccountBalance[] {
  const pools = poolBalances(books.entries, through);
  const funds = new Map<string, SubAccountBalance>();
  const get = (fund: string): SubAccountBalance => {
    let s = funds.get(fund);
    if (!s) {
      const name = books.funds.find((f) => f.id === fund)?.name ?? fund;
      s = { fund, name, inVf: 0, inRegular: 0, cohUsd: 0, cohLocal: 0, cohLocalUsd: 0, cash: 0, total: 0 };
      funds.set(fund, s);
    }
    return s;
  };
  for (const f of books.funds) get(f.id);
  for (const [key, p] of pools) {
    const [fund, account] = key.split('@');
    if (!fund) continue;
    const s = get(fund);
    if (account === 'COH-USD') s.cohUsd += p.usd;
    else if (account === 'COH-LOCAL') { s.cohLocal += p.local; s.cohLocalUsd += p.usd; }
    else if (bankKind(books, account) === 'VF') s.inVf += p.usd;
    // a bank account of no known kind is counted with the Regular Fund rather than lost (C2 would still tie)
    else if (isBank(account)) s.inRegular += p.usd;
  }
  for (const s of funds.values()) {
    s.cash = s.cohUsd + s.cohLocalUsd;
    s.total = s.inVf + s.inRegular + s.cash;
  }
  return [...funds.values()];
}

/** Entries that touch a bank or cash pool without naming the fund on that side — C2. */
export function unassignedMoney(entries: readonly LedgerEntry[]): LedgerEntry[] {
  return entries.filter(
    (e) =>
      e.status === 'POSTED' &&
      (((isBank(e.fromAccount) || isCash(e.fromAccount)) && !e.fromFund) ||
        ((isBank(e.toAccount) || isCash(e.toAccount)) && !e.toFund)),
  );
}
