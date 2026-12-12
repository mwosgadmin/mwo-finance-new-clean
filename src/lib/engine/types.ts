import type { Cents } from './money';

/**
 * Cash on hand: money physically held by the office (docs/accounting-rules.md §2a). Every post has the same two
 * pools — cash in the post's local currency (set in Settings → Post & currency) and cash in USD — so their ids are
 * fixed. Every other account except EXTERNAL is a bank account the post sets up in Settings → Accounts.
 */
export const LOCAL_CASH = 'COH-LOCAL';
export const USD_CASH = 'COH-USD';
export const CASH_POOLS = [LOCAL_CASH, USD_CASH] as const;
/** The counter-account for money coming into or leaving the books. Never carries a balance. */
export const EXTERNAL = 'EXTERNAL';

/**
 * What a bank account is for (rulebook §2):
 *   VF      = VF Collection Fund: collections land here, ADLs are drawn on it, unused authority is returned to it
 *   REGULAR = Regular Fund: ADAs are remitted into it (LDDAP-ADA / ORS)
 */
export type BankKind = 'VF' | 'REGULAR';
export const BANK_KINDS: readonly BankKind[] = ['VF', 'REGULAR'];
export const BANK_KIND_LABEL: Record<BankKind, string> = { VF: 'VF Collection Fund', REGULAR: 'Regular Fund' };

/**
 * The sub-accounts the engine itself relies on. VF-POOL holds VF collections not yet committed (an ADL is a claim on
 * it); MAINT is the bank's maintaining balance; INT-ADJ takes bank interest and adjustments. They are created with
 * the database and cannot be deleted.
 */
export const VF_POOL = 'VF-POOL';
export const SYSTEM_FUNDS = [VF_POOL, 'MAINT', 'INT-ADJ'] as const;

/**
 * What a sub-account is, which decides its reports and its page (rulebook §8):
 *   MOOE       = MOOE-CDRec + LR-MOOE-CDReg, spending by WFP program and UACS category
 *   AF         = AKSYON Fund: AF-CDRec + LR-AF-CDReg, spending by classification
 *   LOCAL_HIRE = CDRec only; its page shows the staff list (Settings → Local hires)
 *   OTHER      = CDRec only (MWRC rent and any other ADA / ADL sub-account)
 *   SYSTEM     = the built-in sub-accounts above: no page and no reports of their own
 */
export type FundCategory = 'MOOE' | 'AF' | 'LOCAL_HIRE' | 'OTHER' | 'SYSTEM';
export const FUND_CATEGORIES: readonly FundCategory[] = ['MOOE', 'AF', 'LOCAL_HIRE', 'OTHER', 'SYSTEM'];
export const FUND_CATEGORY_LABEL: Record<FundCategory, string> = {
  MOOE: 'MOOE',
  AF: 'AKSYON Fund',
  LOCAL_HIRE: 'Local hire',
  OTHER: 'Other (CDRec only)',
  SYSTEM: 'Built-in',
};
/** Types that are spending of an authority (liquidated expenses). */
export const PAYMENT_TYPES = ['EXPENSE', 'BANK_CHARGE', 'REMITTANCE_VARIANCE'] as const;

export type TxnType =
  | 'COLLECTION' | 'REMITTANCE' | 'REMITTANCE_VARIANCE' | 'WITHDRAWAL' | 'EXPENSE' | 'BANK_CHARGE'
  | 'INTEREST' | 'REFUND' | 'RETURN_TO_VF' | 'FX_CONVERSION' | 'FUND_TRANSFER' | 'ADJUSTMENT' | 'OPENING_BALANCE';

export type EntryStatus = 'POSTED' | 'DRAFT' | 'VOID';

/**
 * One Ledger movement: a POSITIVE amount FROM (fromFund @ fromAccount) TO (toFund @ toAccount) (§5).
 * `usd` is the line's USD value in cents (local lines converted once, at their own rate).
 * `local` is the local value in cents when the line touches local (local lines, or USD drawn into local at a rate).
 */
export interface LedgerEntry {
  id: string;
  date: string; // yyyy-mm-dd, the transaction date
  month: string; // yyyy-mm, the liquidation month (month_reported, else the date's month)
  type: TxnType;
  status: EntryStatus;
  authorityRef: string;
  fromFund: string;
  fromAccount: string;
  toFund: string;
  toAccount: string;
  /** the sub-account a payment is charged to (payments from the VF Collection Fund are posted on VF-POOL but charged to the ADL's fund) */
  chargeFund: string;
  /** LOCAL = the post's local currency (its code is a setting, so a post can relabel it without touching a row) */
  currency: 'USD' | 'LOCAL';
  amount: Cents; // in `currency`
  fxRate: number | null; // local currency per 1 USD
  usd: Cents;
  local: Cents | null;
  orNo: string;
  payee: string;
  particulars: string;
  ofwBeneficiary: string;
  uacsId: string;
  programId: string;
  docRef: string;
  stmtLineId: string;
  notes: string;
  /** who paid it out of their own pocket (sub-account trackers); '' when paid from office cash */
  payor?: string;
  /** false while the payor is still owed the money */
  paid?: boolean;
  /** AKSYON Fund tracker: classification id (AF_CLASSIFICATIONS) and subclassification; the AF column follows */
  classification?: string;
  subclassification?: string;
  /**
   * AUTO: the authority and rate were read off the cash, so re-stamping may move them. PINNED: set by hand, and
   * left alone. UNASSIGNED: entered when no cash was on hand to read them off, so there is no authority on it yet
   * and its rate is a stand-in — re-stamping assigns both once the withdrawal that funds it is recorded.
   */
  stamp?: 'AUTO' | 'PINNED' | 'UNASSIGNED';
}

/** WFP program an expense belongs to (ref_Programs). */
export interface Program {
  id: string;
  name: string;
  active: boolean;
}

export interface StatementLine {
  id: string;
  account: string;
  date: string;
  description: string;
  debit: Cents;
  credit: Cents;
  runningBalance: Cents | null;
  isSplit: boolean;
  fund: string;
  authorityRef: string;
  type: string;
  matchedLedgerIds: string[];
}

export interface Authority {
  ref: string;
  type: string; // ADA | ADL
  docNo: string;
  dateIssued: string;
  dateReceived: string;
  bankAccount: string;
  purpose: string;
  authorized: Cents;
  status: string; // OPEN | CLOSED | SUPERSEDED
}

export interface AuthorityLine {
  id: string;
  ref: string;
  fund: string;
  amount: Cents;
  appliesCy: number;
}

export interface Fund {
  id: string;
  name: string;
  /** a FundCategory; anything else is read as OTHER */
  category: string;
  /** ADA or ADL: how the sub-account is usually funded ('' when it is not funded by an authority) */
  authorityType: string;
  homeAccount: string;
  active: boolean;
}

export interface Uacs {
  id: string; // UACS-001 … or AF-01 … AF-08
  code: string;
  name: string;
  cdregColumn: boolean;
  active: boolean;
}

export interface BankAccount {
  id: string;
  name: string;
  accountNo: string;
  currency: string;
  /** a BankKind for a bank account; CASH for the two cash pools */
  kind: string;
}

export interface ControlTotal {
  fund: string;
  type: string;
  cy: number;
  expected: Cents;
  source: string;
}

export interface Liquidation {
  id: string;
  ref: string;
  amountUsd: Cents;
  status: string;
}

/** Everything the engine reads. */
export interface Books {
  entries: LedgerEntry[];
  statements: StatementLine[];
  authorities: Authority[];
  lines: AuthorityLine[];
  funds: Fund[];
  uacs: Uacs[];
  accounts: BankAccount[];
  controlTotals: ControlTotal[];
  liquidations: Liquidation[];
  programs: Program[];
  /** liquidation months an Admin has locked: nothing new may be reported in them (yyyy-mm, ascending) */
  lockedMonths: string[];
  /**
   * The first year the Ledger covers (Settings → Post & currency). Authority lines for an earlier year are history:
   * whatever was drawn or spent before it is in the opening balances (rulebook §4).
   */
  opensCy: number;
  /** The post's local currency code, e.g. SGD (Settings → Post & currency): the label for LOCAL amounts. */
  localCurrency: string;
}
