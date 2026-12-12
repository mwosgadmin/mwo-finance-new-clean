import { localToUsd, usdToLocal, type Cents } from './money';
import { bankAccounts, bankKind, isBank, isCash, liquidationMonthFor } from './ledger';
import { CASH_POOLS, EXTERNAL, type Books, type LedgerEntry, type TxnType } from './types';

/** What a person types for an entry; id, status and the USD / local values are set by the app. */
export type EntryInput = Omit<LedgerEntry, 'id' | 'status' | 'usd' | 'local'>;

export const TXN_TYPES: readonly TxnType[] = [
  'EXPENSE', 'WITHDRAWAL', 'BANK_CHARGE', 'REFUND', 'COLLECTION', 'REMITTANCE', 'REMITTANCE_VARIANCE', 'INTEREST',
  'RETURN_TO_VF', 'FX_CONVERSION', 'FUND_TRANSFER', 'ADJUSTMENT', 'OPENING_BALANCE',
];
/** The accounts an entry can name: the post's bank accounts, the two cash pools, and outside. */
export function entryAccounts(books: Pick<Books, 'accounts'>): string[] {
  return [...bankAccounts(books), ...CASH_POOLS, EXTERNAL];
}

/** VF and REGULAR: a bank account of that kind (Settings → Accounts). */
type Kind = 'EXTERNAL' | 'BANK' | 'CASH' | 'ANY' | 'VF' | 'REGULAR' | (typeof CASH_POOLS)[number];

/** What each type moves (rulebook §5): used for the hints on the form and to check an entry. */
export const TYPE_RULE: Record<TxnType, { from: Kind[]; to: Kind[]; hint: string }> = {
  COLLECTION: { from: ['EXTERNAL'], to: ['VF'], hint: 'Outside → the VF Collection Fund (VF-POOL, uncommitted): verification fees and other collections.' },
  REMITTANCE: { from: ['EXTERNAL'], to: ['REGULAR'], hint: 'Outside → the Regular Fund: an ADA at its declared amount.' },
  REMITTANCE_VARIANCE: { from: ['BANK'], to: ['EXTERNAL'], hint: 'Bank → outside: declared less received. Charged to the sub-account named on the ADA (usually MOOE), no authority.' },
  WITHDRAWAL: { from: ['BANK'], to: ['CASH'], hint: 'Bank → cash. Enter the rate actually obtained.' },
  EXPENSE: { from: ['CASH', 'BANK'], to: ['EXTERNAL'], hint: 'Cash or bank → outside. Needs the UACS (or AF column) and the OR no. where there is one.' },
  BANK_CHARGE: { from: ['BANK'], to: ['EXTERNAL'], hint: 'Bank → outside. Regular Fund charges are usually absorbed by MOOE with no authority.' },
  INTEREST: { from: ['EXTERNAL'], to: ['BANK'], hint: 'Outside → bank, booked to Adjustment / Interest.' },
  REFUND: { from: ['EXTERNAL'], to: ['CASH', 'BANK'], hint: 'Outside → cash or bank. Reduces the spent amount of its authority.' },
  RETURN_TO_VF: { from: ['CASH', 'BANK'], to: ['VF'], hint: 'Cash or bank → the VF Collection Fund: unused authority returned.' },
  FX_CONVERSION: { from: ['COH-LOCAL', 'COH-USD'], to: ['COH-LOCAL', 'COH-USD'], hint: 'Local-currency cash ↔ USD cash, in the same sub-account.' },
  FUND_TRANSFER: { from: ['ANY'], to: ['ANY'], hint: 'Sub-account → another sub-account: the only way to mix ADA and ADL money.' },
  ADJUSTMENT: { from: ['ANY'], to: ['ANY'], hint: 'Any movement that corrects the books. Say why in the notes.' },
  OPENING_BALANCE: { from: ['EXTERNAL'], to: ['BANK', 'CASH'], hint: 'Outside → a sub-account’s bank or cash position on 1 January.' },
};

const KIND_LABEL: Record<string, string> = {
  EXTERNAL: 'outside', BANK: 'a bank account', CASH: 'cash', ANY: 'any account', VF: 'the VF Collection Fund', REGULAR: 'the Regular Fund',
  'COH-LOCAL': 'local-currency cash', 'COH-USD': 'USD cash',
};
const describe = (kinds: Kind[]) => kinds.map((k) => KIND_LABEL[k] ?? k).join(' or ');

function kindMatches(books: Pick<Books, 'accounts'>, account: string, kind: Kind): boolean {
  if (kind === 'ANY') return true;
  if (kind === 'EXTERNAL') return account === EXTERNAL;
  if (kind === 'BANK') return isBank(account);
  if (kind === 'CASH') return isCash(account);
  if (kind === 'VF' || kind === 'REGULAR') return bankKind(books, account) === kind;
  return account === kind;
}

export interface EntryValidation {
  /** field name → first problem found; empty when the entry can be saved */
  errors: Record<string, string>;
  usd: Cents;
  local: Cents | null;
}

/**
 * Checks an entry against the rulebook and works out its USD and local-currency values: local lines are converted
 * once at their own rate; a USD line with a rate also carries its local value.
 */
export function validateEntry(
  x: EntryInput,
  books: Pick<Books, 'funds' | 'authorities' | 'uacs' | 'statements' | 'accounts'> & { lockedMonths?: readonly string[] },
): EntryValidation {
  const errors: Record<string, string> = {};
  const err = (field: string, message: string) => { errors[field] ??= message; };
  const funds = new Set(books.funds.map((f) => f.id));

  if (!/^\d{4}-\d{2}-\d{2}$/.test(x.date) || Number.isNaN(Date.parse(x.date))) err('date', 'Enter the date.');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(x.month)) err('month', 'Enter the liquidation month.');
  // a month already reported is locked: the transaction may be dated in it, but not liquidated in it
  else if (books.lockedMonths?.includes(x.month)) {
    err('month', `${x.month} is locked — it has been reported. Report this in ${liquidationMonthFor(x.date || `${x.month}-01`, books.lockedMonths)} instead.`);
  }
  const rule = TYPE_RULE[x.type];
  if (!rule) err('type', 'Choose the type.');
  // an opening position can be nil (a sub-account that held nothing on 1 January)
  const minimum = x.type === 'OPENING_BALANCE' ? 0 : 1;
  if (!Number.isInteger(x.amount) || x.amount < minimum) err('amount', minimum ? 'Enter an amount above zero.' : 'Enter the amount (zero or more).');
  if (x.currency !== 'USD' && x.currency !== 'LOCAL') err('currency', 'Choose USD or the local currency.');

  const accounts = entryAccounts(books);
  const sides = [['from', x.fromAccount, x.fromFund], ['to', x.toAccount, x.toFund]] as const;
  for (const [side, account, fund] of sides) {
    if (!accounts.includes(account)) err(`${side}Account`, 'Choose the account.');
    else if (account !== 'EXTERNAL' && !fund) err(`${side}Fund`, 'Choose the sub-account.');
    if (fund && !funds.has(fund)) err(`${side}Fund`, 'Unknown sub-account.');
  }
  if (x.fromAccount === x.toAccount && x.fromFund === x.toFund) err('toAccount', 'From and to are the same.');
  if (rule) {
    if (!rule.from.some((k) => kindMatches(books, x.fromAccount, k))) err('fromAccount', `This type moves money from ${describe(rule.from)}.`);
    if (!rule.to.some((k) => kindMatches(books, x.toAccount, k))) err('toAccount', `This type moves money to ${describe(rule.to)}.`);
  }
  if (x.type === 'FX_CONVERSION') {
    if (x.fromAccount === x.toAccount) err('toAccount', 'Convert between local-currency cash and USD cash.');
    if (x.fromFund !== x.toFund) err('toFund', 'A conversion stays in the same sub-account.');
  }
  if (x.type === 'FUND_TRANSFER' && x.fromFund === x.toFund) err('toFund', 'Transfer to a different sub-account.');
  if (x.type === 'EXPENSE' && !x.uacsId) err('uacsId', 'An expense needs its UACS (or AF column).');

  if (x.chargeFund && !funds.has(x.chargeFund)) err('chargeFund', 'Unknown sub-account.');
  if (x.authorityRef && !books.authorities.some((a) => a.ref === x.authorityRef)) err('authorityRef', 'Unknown ADA / ADL.');
  if (x.uacsId && !books.uacs.some((u) => u.id === x.uacsId)) err('uacsId', 'Unknown UACS.');

  if (x.fxRate !== null && !(x.fxRate > 0)) err('fxRate', 'The rate must be above zero.');
  const touchesLocalCash = x.fromAccount === 'COH-LOCAL' || x.toAccount === 'COH-LOCAL';
  if ((x.currency === 'LOCAL' || touchesLocalCash) && !x.fxRate) err('fxRate', 'Enter the rate (local currency per 1 USD).');

  if (x.stmtLineId) {
    const line = books.statements.find((s) => s.id === x.stmtLineId);
    if (!line) err('stmtLineId', 'Unknown statement line.');
    else if (line.account !== x.fromAccount && line.account !== x.toAccount) err('stmtLineId', `That statement line is on ${line.account}, which this entry does not touch.`);
  }

  const rate = x.fxRate ?? 0;
  const usd = x.currency === 'LOCAL' ? localToUsd(x.amount, rate) : x.amount;
  const local = x.currency === 'LOCAL' ? x.amount : rate ? usdToLocal(x.amount, rate) : null;
  return { errors, usd, local };
}

/** Next Ledger id for the month of `date`: L-yyyymm-nnnn. */
export function nextEntryId(existingIds: readonly string[], date: string): string {
  const prefix = `L-${date.slice(0, 4)}${date.slice(5, 7)}-`;
  const max = existingIds.filter((id) => id.startsWith(prefix)).reduce((m, id) => Math.max(m, Number(id.slice(prefix.length)) || 0), 0);
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}

/** Next statement line id: the account without dashes, then yyyy-mm-nnn (VFBANK-2026-09-001). */
export function nextStatementId(existingIds: readonly string[], account: string, date: string): string {
  const prefix = `${account.replace(/-/g, '')}-${date.slice(0, 7)}-`;
  const max = existingIds.filter((id) => id.startsWith(prefix)).reduce((m, id) => Math.max(m, Number(id.slice(prefix.length)) || 0), 0);
  return `${prefix}${String(max + 1).padStart(3, '0')}`;
}
