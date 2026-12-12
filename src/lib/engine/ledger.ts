import type { Cents } from './money';
import { BANK_KINDS, CASH_POOLS, EXTERNAL, LOCAL_CASH, PAYMENT_TYPES, type BankKind, type Books, type LedgerEntry } from './types';

export const isCash = (account: string): boolean => (CASH_POOLS as readonly string[]).includes(account);
/**
 * Bank accounts are the post's own (Settings → Accounts), so they are not a fixed list: any account that is not cash
 * on hand and not EXTERNAL is a bank account. Entries can only name accounts that exist (validateEntry).
 */
export const isBank = (account: string): boolean => !!account && account !== EXTERNAL && !isCash(account);

/** What a bank account is for, or null for cash, EXTERNAL or an account the books do not know. */
export function bankKind(books: Pick<Books, 'accounts'>, account: string): BankKind | null {
  if (!isBank(account)) return null;
  const kind = books.accounts.find((a) => a.id === account)?.kind;
  return (BANK_KINDS as readonly string[]).includes(kind ?? '') ? (kind as BankKind) : null;
}

/** The post's bank accounts, optionally of one kind, in the order Settings lists them. */
export function bankAccounts(books: Pick<Books, 'accounts'>, kind?: BankKind): string[] {
  return books.accounts.filter((a) => isBank(a.id) && (!kind || a.kind === kind)).map((a) => a.id);
}

export const isVfBank = (books: Pick<Books, 'accounts'>, account: string): boolean => bankKind(books, account) === 'VF';
export const isRegularBank = (books: Pick<Books, 'accounts'>, account: string): boolean => bankKind(books, account) === 'REGULAR';

export const isPayment = (type: string): boolean => (PAYMENT_TYPES as readonly string[]).includes(type);

export const postedOnly = (entries: readonly LedgerEntry[]): LedgerEntry[] => entries.filter((e) => e.status === 'POSTED');

/** The amount as it moves through a pool: local-currency cents for local cash, USD cents anywhere else. */
export function amountInPool(e: LedgerEntry, pool: string): Cents {
  return pool === LOCAL_CASH ? (e.local ?? 0) : e.usd;
}

export const monthOf = (date: string): string => date.slice(0, 7);

/** Last calendar day of a yyyy-mm month, as yyyy-mm-dd. */
export function lastDayOf(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(d).padStart(2, '0')}`;
}

/** The yyyy-mm month after this one. */
export function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

/**
 * The liquidation month a transaction goes in: the month it falls in, or — when an Admin has locked that month
 * because it has already been reported — the next month still open (Labor Attaché, 12 Oct 2026). A transaction can
 * always be *dated* in a locked month; it just cannot be *reported* in one.
 */
export function liquidationMonthFor(date: string, lockedMonths: readonly string[] = []): string {
  const locked = new Set(lockedMonths);
  let month = monthOf(date);
  // locked months are set by hand and few; the guard only stops a runaway if every month were somehow locked
  for (let i = 0; locked.has(month) && i < 240; i++) month = nextMonth(month);
  return month;
}

/** Inclusive list of yyyy-mm months. */
export function monthRange(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out;
}
