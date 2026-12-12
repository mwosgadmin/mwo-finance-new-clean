import type { Cents } from './money';
import { authorityStatus, freeToCommit, type AuthorityStatus, type FreeToCommit } from './authorities';
import { accountBalance, subAccountBalances, type SubAccountBalance } from './balances';
import { runChecks, type CheckResult } from './checks';
import { bankAccounts, isPayment, lastDayOf, monthRange } from './ledger';
import { fundCategory } from './funds';
import { VF_POOL, type Books } from './types';

/**
 * Where an authority's money comes from (docs/accounting-rules.md §2):
 *   REGULAR = Regular Fund, through LDDAP-ADA / ORS
 *   VF      = VF Collection Fund, through ADL
 */
export type FundSource = 'REGULAR' | 'VF';
export const FUND_SOURCE_LABEL: Record<FundSource, string> = { REGULAR: 'Regular Fund', VF: 'VF Collection Fund' };
const SOURCE_TYPE: Record<FundSource, 'ADA' | 'ADL'> = { REGULAR: 'ADA', VF: 'ADL' };

export interface OverviewAuthority {
  ref: string;
  status: string;
  closedReason: AuthorityStatus['closedReason'];
  purpose: string;
  inScope: Cents;
  unwithdrawn: Cents;
  cashOnHand: Cents;
  spent: Cents;
}

/** The currencies cash on hand is held in. usd + localUsd = the card's cashOnHand. */
export interface CashBreakdown {
  /** USD notes */
  usd: Cents;
  /** local-currency notes, in the local currency */
  local: Cents;
  /** the local notes in USD, at the rates of the withdrawals they came from */
  localUsd: Cents;
}

/** One card: a sub-account's money from one source (a sub-account funded both ways gets two cards). */
export interface OverviewCard {
  fund: string;
  name: string;
  category: string;
  source: FundSource;
  /** null when the money is held without an authority this year (maintaining balance, interest, absorbed charges) */
  authorityType: 'ADA' | 'ADL' | null;
  /** bank balance of the sub-account in this source's account (Regular Fund for REGULAR; its own VF balance for VF) */
  bank: Cents;
  /** USD equivalent */
  cashOnHand: Cents;
  /** by currency; null when the sub-account's cash is spread over two cards and cannot be split by currency */
  cash: CashBreakdown | null;
  /** the label of the local currency the cash is held in (SGD, MYR …; "Local" until the post sets one) */
  currency: string;
  /** Σ unwithdrawn of open authorities, never below zero per authority */
  notWithdrawn: Cents;
  /** Σ drawn or spent beyond open authorities */
  overdrawn: Cents;
  /** cash on hand + not withdrawn, never below zero (requirements decision 3) */
  availableForUtilization: Cents;
  /** ADA: bank + cash. ADL: undrawn ADL (net of overdrawn) + own bank + cash. */
  allInBalance: Cents;
  /** Σ in-scope authority for the year */
  totalAuthority: Cents;
  /** Σ spent under those authorities: payments from cash or bank, less refunds (the ledger, not liquidation reports) */
  spent: Cents;
  authorities: OverviewAuthority[];
}

export interface OverviewGroup {
  key: 'MOOE' | 'AKSYON' | 'OTHER';
  title: string;
  cards: OverviewCard[];
}

export interface Overview {
  /** the label of the local currency (SGD, MYR …; "Local" until the post sets one) */
  currency: string;
  accounts: {
    regularFund: Cents;
    vfCollectionFund: Cents;
    /** USD equivalent of cashUsd + cashLocalUsd */
    cashOnHand: Cents;
    cashUsd: Cents;
    cashLocal: Cents;
    cashLocalUsd: Cents;
    /** the sub-accounts holding the cash, largest first; only those with any (3 Dec 2026) */
    cashBySubAccount: { fund: string; name: string; local: Cents; localUsd: Cents; usd: Cents }[];
  };
  freeToCommit: FreeToCommit;
  groups: OverviewGroup[];
  trends: {
    months: string[];
    regularFund: Cents[];
    vfCollectionFund: Cents[];
    paymentsUsd: Cents[];
    /**
     * Spending of the MOOE and AKSYON Fund sub-accounts month to month, each on its own: posted payments charged to
     * it, in USD value, by liquidation month. Its months run to the latest month any has a payment in, which can be
     * later than the last bank statement typed in.
     */
    spending: { months: string[]; funds: { fund: string; name: string; values: Cents[] }[] };
  };
  checks: CheckResult[];
}

const GROUP_OF: Record<string, OverviewGroup['key']> = { MOOE: 'MOOE', AF: 'AKSYON' };
const GROUP_TITLE: Record<OverviewGroup['key'], string> = { MOOE: 'MOOE', AKSYON: 'AKSYON Fund', OTHER: 'Other sub-accounts' };
const HIDDEN_FUNDS = [VF_POOL];
/** the sub-accounts with a spending chart on the Overview: the active MOOE and AKSYON Fund ones */
export const spendingFunds = (books: Pick<Books, 'funds'>): string[] =>
  books.funds.filter((f) => f.active && ['MOOE', 'AF'].includes(fundCategory(f))).map((f) => f.id);
/** at most this many months on a spending chart, ending with the latest */
const SPENDING_MONTHS = 12;

/**
 * The Overview's cards: one per sub-account and source of its money. The sub-account pages read their own card from
 * here too, so the two always show the same figures.
 */
export function overviewCards(
  books: Books,
  statuses: readonly AuthorityStatus[] = authorityStatus(books),
  subs: ReadonlyMap<string, SubAccountBalance> = new Map(subAccountBalances(books).map((s) => [s.fund, s])),
): OverviewCard[] {
  const currency = books.localCurrency || 'Local';
  const byFund = new Map<string, AuthorityStatus[]>();
  for (const s of statuses) if (s.status !== 'SUPERSEDED') byFund.set(s.fund, [...(byFund.get(s.fund) ?? []), s]);

  const cards: OverviewCard[] = [];
  for (const fund of books.funds) {
    const sub = subs.get(fund.id);
    if (!sub || HIDDEN_FUNDS.includes(fund.id)) continue;
    const auths = byFund.get(fund.id) ?? [];
    const ofType = (t: 'ADA' | 'ADL') => auths.filter((a) => a.type === t);
    const sources = (['VF', 'REGULAR'] as FundSource[]).filter((src) =>
      ofType(SOURCE_TYPE[src]).some((a) => a.inScope !== 0 || a.status === 'OPEN') ||
      (src === 'REGULAR' ? sub.inRegular !== 0 : sub.inVf !== 0));
    if (!sources.length && sub.cash !== 0) sources.push('REGULAR');
    if (!sources.length) continue;

    // cash not carried by any authority goes to the sub-account's main source
    const attributed = auths.reduce((a, s) => a + s.cashOnHand, 0);
    const mainSource: FundSource = ofType('ADL').some((a) => a.inScope !== 0) ? 'VF' : 'REGULAR';

    const fundCards: OverviewCard[] = [];
    for (const source of sources) {
      const list = ofType(SOURCE_TYPE[source]);
      const open = list.filter((a) => a.status === 'OPEN');
      const shown = list.filter((a) => a.inScope !== 0 || a.status === 'OPEN');
      const notWithdrawn = open.reduce((a, s) => a + Math.max(0, s.unwithdrawn), 0);
      const overdrawn = open.reduce((a, s) => a + Math.max(0, -s.unwithdrawn), 0);
      const cashOnHand = list.reduce((a, s) => a + s.cashOnHand, 0) + (source === mainSource ? sub.cash - attributed : 0);
      const bank = source === 'REGULAR' ? sub.inRegular : sub.inVf;
      fundCards.push({
        fund: fund.id,
        name: fund.name,
        category: fundCategory(fund),
        source,
        authorityType: shown.length ? SOURCE_TYPE[source] : null,
        bank,
        cashOnHand,
        cash: null,
        currency,
        notWithdrawn,
        overdrawn,
        availableForUtilization: Math.max(0, cashOnHand + notWithdrawn),
        allInBalance: source === 'REGULAR' ? bank + cashOnHand : bank + notWithdrawn - overdrawn + cashOnHand,
        totalAuthority: list.reduce((a, s) => a + s.inScope, 0),
        spent: list.reduce((a, s) => a + s.spent, 0),
        authorities: shown.map((a) => ({
          ref: a.ref, status: a.status, closedReason: a.closedReason, purpose: a.purpose, inScope: a.inScope, unwithdrawn: a.unwithdrawn, cashOnHand: a.cashOnHand, spent: a.spent,
        })),
      });
    }
    // the currency split is known for the sub-account as a whole, so it goes on the card holding all of its cash
    const holder = fundCards.find((c) => c.cashOnHand === sub.cash && fundCards.every((o) => o === c || o.cashOnHand === 0));
    if (holder) holder.cash = { usd: sub.cohUsd, local: sub.cohLocal, localUsd: sub.cohLocalUsd };
    cards.push(...fundCards);
  }
  return cards;
}

export function buildOverview(books: Books): Overview {
  const currency = books.localCurrency || 'Local';
  const statuses = authorityStatus(books);
  const subs = new Map(subAccountBalances(books).map((s) => [s.fund, s]));
  const cards = overviewCards(books, statuses, subs);
  const groups = (['MOOE', 'AKSYON', 'OTHER'] as const).map((key) => ({
    key,
    title: GROUP_TITLE[key],
    cards: cards.filter((c) => (GROUP_OF[c.category] ?? 'OTHER') === key),
  }));

  let cashUsd = 0;
  let cashLocal = 0;
  let cashLocalUsd = 0;
  for (const s of subs.values()) { cashUsd += s.cohUsd; cashLocal += s.cohLocal; cashLocalUsd += s.cohLocalUsd; }

  const dates = books.statements.map((s) => s.date).sort();
  const months = dates.length ? monthRange(dates[0].slice(0, 7), dates[dates.length - 1].slice(0, 7)) : [];
  const paymentsByMonth = new Map<string, Cents>();
  for (const e of books.entries) if (e.status === 'POSTED' && isPayment(e.type)) paymentsByMonth.set(e.month, (paymentsByMonth.get(e.month) ?? 0) + e.usd);

  // a payment out of the VF pool's bank is charged to the sub-account named on it
  const charted = spendingFunds(books);
  const spentBy = new Map<string, Map<string, Cents>>(charted.map((f) => [f, new Map<string, Cents>()]));
  for (const e of books.entries) {
    if (e.status !== 'POSTED' || !isPayment(e.type)) continue;
    const byMonth = spentBy.get(e.fromFund === VF_POOL ? e.chargeFund : e.fromFund);
    if (byMonth) byMonth.set(e.month, (byMonth.get(e.month) ?? 0) + e.usd);
  }
  const spendMonthsAll = [...new Set([...spentBy.values()].flatMap((m) => [...m.keys()]))].sort();
  const spendMonths = spendMonthsAll.length
    ? monthRange(spendMonthsAll[0], spendMonthsAll[spendMonthsAll.length - 1]).slice(-SPENDING_MONTHS)
    : [];
  const cashBySubAccount = [...subs.values()]
    .filter((s) => s.cohLocal !== 0 || s.cohUsd !== 0)
    .map((s) => ({ fund: s.fund, name: s.name, local: s.cohLocal, localUsd: s.cohLocalUsd, usd: s.cohUsd }))
    .sort((a, b) => (b.localUsd + b.usd) - (a.localUsd + a.usd) || a.name.localeCompare(b.name));

  const regular = bankAccounts(books, 'REGULAR');
  const vf = bankAccounts(books, 'VF');
  return {
    currency,
    accounts: {
      regularFund: accountBalance(books.entries, regular),
      vfCollectionFund: accountBalance(books.entries, vf),
      cashOnHand: cashUsd + cashLocalUsd,
      cashUsd,
      cashLocal,
      cashLocalUsd,
      cashBySubAccount,
    },
    freeToCommit: freeToCommit(books, statuses),
    groups,
    trends: {
      months,
      regularFund: months.map((m) => accountBalance(books.entries, regular, lastDayOf(m))),
      vfCollectionFund: months.map((m) => accountBalance(books.entries, vf, lastDayOf(m))),
      paymentsUsd: months.map((m) => paymentsByMonth.get(m) ?? 0),
      spending: {
        months: spendMonths,
        funds: charted.map((fund) => ({
          fund,
          name: books.funds.find((f) => f.id === fund)?.name ?? fund,
          values: spendMonths.map((m) => spentBy.get(fund)?.get(m) ?? 0),
        })),
      },
    },
    checks: runChecks(books),
  };
}
