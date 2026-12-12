import { afClassificationName, afColumnFor, entryAfClassification } from './afClassification';
import { byDateReceived } from './authorities';
import type { EntryInput } from './entryRules';
import { amountInPool, bankAccounts, bankKind, isBank, isCash, isPayment, lastDayOf, liquidationMonthFor, nextMonth } from './ledger';
import type { Cents } from './money';
import { overviewCards } from './overview';
import { reportData } from './reports';
import { subAccountBalances } from './balances';
import { findFund, fundCategory } from './funds';
import { VF_POOL, type Books, type LedgerEntry } from './types';

/**
 * Sub-account trackers (the office's MOOE sheet, on the Ledger): one page per sub-account that holds cash. MOOE and
 * the CDRec-only sub-accounts group spending by WFP program and category (UACS); AKSYON Fund sub-accounts by
 * classification and subclassification (the AF column follows). Cash comes in by withdrawal (rulebook §2): under an
 * ADL from the VF Collection Fund, under an ADA from the sub-account's own money in the Regular Fund.
 */
export type TrackerKind = 'MOOE' | 'AF';

export interface TrackerFundConfig {
  fund: string;
  title: string;
  kind: TrackerKind;
  path: string;
  authorityType: 'ADL' | 'ADA';
  withdrawFrom: { fund: string; account: string };
}

/** The page of a sub-account's tracker. */
export const trackerPath = (fund: string): string => `/sub-accounts/${encodeURIComponent(fund)}`;

/**
 * A sub-account's tracker, from how it is set up (Settings → Sub-accounts): AKSYON Fund sub-accounts group by
 * classification, every other one like MOOE. Cash is withdrawn under the sub-account's usual authority — an ADL from
 * VF-POOL in the VF Collection Fund, an ADA from the sub-account's own money in the Regular Fund — out of its home
 * account when that is a bank of the right kind, else the post's first such bank. Null for the built-in sub-accounts.
 */
export function trackerConfig(books: Pick<Books, 'funds' | 'accounts'>, fundId: string): TrackerFundConfig | null {
  const f = findFund(books, fundId);
  const category = fundCategory(f);
  if (!f || category === 'SYSTEM') return null;
  const authorityType: 'ADA' | 'ADL' = f.authorityType === 'ADA' || (!f.authorityType && category === 'AF') ? 'ADA' : 'ADL';
  const kind = authorityType === 'ADL' ? 'VF' : 'REGULAR';
  const account = bankKind(books, f.homeAccount) === kind ? f.homeAccount : bankAccounts(books, kind)[0] ?? '';
  return {
    fund: f.id, title: f.name, kind: category === 'AF' ? 'AF' : 'MOOE', path: trackerPath(f.id), authorityType,
    withdrawFrom: authorityType === 'ADL' ? { fund: VF_POOL, account } : { fund: f.id, account },
  };
}

/** Every sub-account with a tracker page, in the order Settings lists them; inactive ones only when asked. */
export function trackerFunds(books: Pick<Books, 'funds' | 'accounts'>, opts: { includeInactive?: boolean } = {}): TrackerFundConfig[] {
  return books.funds
    .filter((f) => opts.includeInactive || f.active)
    .map((f) => trackerConfig(books, f.id))
    .filter((c): c is TrackerFundConfig => c !== null);
}

const DIMENSIONS: Record<TrackerKind, { first: string; second: string }> = {
  MOOE: { first: 'WFP program', second: 'Category' },
  AF: { first: 'Classification', second: 'Subclassification' },
};

export interface Amount {
  amount: Cents;
  currency: 'LOCAL' | 'USD';
}

export interface TrackerRow {
  entry: LedgerEntry;
  /** cash received into the sub-account's cash */
  debit: Amount | null;
  /** paid out of its cash, or straight from a bank for it */
  credit: Amount | null;
  /** UACS category (MOOE) or AF column (AF) */
  category: string;
  uacsCode: string;
  /** WFP program (MOOE) or classification (AF) */
  group: string;
  /** AF only: subclassification */
  subgroup: string;
}

export interface Slice {
  key: string;
  name: string;
  local: Cents;
  usd: Cents;
  /** share of the period's USD spending, 0–1 */
  share: number;
}

export interface SpendBreakdown {
  from: string;
  to: string;
  totalLocal: Cents;
  totalUsd: Cents;
  /** by WFP program (MOOE) or classification (AF) */
  byFirst: Slice[];
  /** by category (MOOE) or subclassification (AF) */
  bySecond: Slice[];
}

export interface Payable {
  payor: string;
  count: number;
  local: Cents;
  usd: Cents;
}

export interface Tracker extends TrackerFundConfig {
  fundName: string;
  dimensions: { first: string; second: string };
  cash: { local: Cents; usd: Cents; usdEquivalent: Cents };
  notWithdrawn: Cents;
  bankRegular: Cents;
  availableForUtilization: Cents;
  thisMonth: { month: string; local: Cents; usd: Cents; count: number };
  payables: Payable[];
  payablesTotal: { local: Cents; usd: Cents; count: number };
  /** newest first; voided entries left out */
  rows: TrackerRow[];
  /** months with spending, newest first (always includes the selected month) */
  spendMonths: string[];
  month: string;
  breakdown: { month: SpendBreakdown; ytd: SpendBreakdown };
  /** every cash lot still holding money, oldest first: a payment takes them in turn (§6) */
  lots: CashLot[];
  /**
   * The same lots for showing on the page, but keeping the ones that have gone negative — spending that ran ahead
   * of the draw at that rate. Those are left out of `lots` because nothing can be paid from them, so this is what
   * adds up to the cash on hand (Labor Attaché, 3 Nov 2026).
   */
  cashByLot: CashLot[];
  /**
   * The local cash to spend next (oldest lot still holding money, §6): its rate and authority. Provisional when no
   * local cash is on hand, so the rate stands only until a withdrawal is recorded.
   */
  localLot: { rate: number; authorityRef: string; provisional: boolean } | null;
}

export function trackerMoves(e: LedgerEntry, fund: string) {
  const inCash = e.toFund === fund && isCash(e.toAccount);
  const outCash = e.fromFund === fund && isCash(e.fromAccount);
  const bankPay = isPayment(e.type) && isBank(e.fromAccount) && (e.fromFund === fund || e.chargeFund === fund);
  return { inCash, outCash, bankPay, any: inCash || outCash || bankPay };
}

/**
 * The Disbursement Voucher for an entry, or null when it has none.
 *
 * A DV covers a disbursement: a payment out of a sub-account's cash, or one made straight from its bank. Everything
 * else has nothing to voucher — a withdrawal moves money without spending it, an FX conversion swaps one pocket for
 * another, and a refund brings money back.
 *
 * Every sub-account has them. The voucher belongs to the entry, so it lives under the entry and the rule lives
 * here — one place, so the pages that offer a DV and the page that renders one cannot disagree.
 *
 * A payment out of the VF pool's bank is charged to the sub-account named on it, which is the one that disbursed.
 */
export function dvFor(e: LedgerEntry): { fund: string; path: string } | null {
  if (e.status === 'VOID' || !isPayment(e.type)) return null;
  const fund = isCash(e.fromAccount)
    ? e.fromFund
    : isBank(e.fromAccount)
      ? (e.fromFund === VF_POOL ? e.chargeFund : e.fromFund)
      : '';
  if (!fund) return null;
  return { fund, path: `/ledgers/${encodeURIComponent(e.id)}/dv` };
}

const inPool = (e: LedgerEntry, account: string): Amount =>
  account === 'COH-LOCAL' ? { amount: e.local ?? 0, currency: 'LOCAL' } : { amount: e.usd, currency: 'USD' };

/** What a payor is owed for a line they paid: the cash it took, in its currency, else (paid from the bank) its USD. */
const owedFor = (e: LedgerEntry, m: ReturnType<typeof trackerMoves>): Amount =>
  m.outCash ? inPool(e, e.fromAccount) : { amount: e.usd, currency: 'USD' };

/** Spending of a posted entry: payments out of cash or bank, less refunds into cash. local only for local cash. */
function spending(e: LedgerEntry, fund: string): { local: Cents; usd: Cents } | null {
  if (e.status !== 'POSTED') return null;
  const m = trackerMoves(e, fund);
  if (isPayment(e.type) && m.outCash) return { local: e.fromAccount === 'COH-LOCAL' ? e.local ?? 0 : 0, usd: e.usd };
  if (m.bankPay) return { local: 0, usd: e.usd };
  if (e.type === 'REFUND' && m.inCash) return { local: e.toAccount === 'COH-LOCAL' ? -(e.local ?? 0) : 0, usd: -e.usd };
  return null;
}

/** The two groupings of a tracker's spending, as [key, label] for an entry. */
function groupings(books: Books, kind: TrackerKind) {
  const programs = new Map(books.programs.map((p) => [p.id, p.name]));
  const uacs = new Map(books.uacs.map((u) => [u.id, u.name]));
  if (kind === 'AF') {
    return (e: LedgerEntry) => {
      const c = entryAfClassification(e);
      const name = afClassificationName(c.classification);
      return {
        first: [c.classification, name] as const,
        second: [`${c.classification}|${c.subclassification}`, c.subclassification ? `${name} · ${c.subclassification}` : name] as const,
      };
    };
  }
  return (e: LedgerEntry) => ({
    first: [e.programId, programs.get(e.programId) ?? (e.programId ? e.programId : 'No WFP program')] as const,
    second: [e.uacsId, uacs.get(e.uacsId) ?? (e.uacsId ? e.uacsId : 'No category')] as const,
  });
}

function breakdown(books: Books, fund: string, kind: TrackerKind, from: string, to: string): SpendBreakdown {
  const group = groupings(books, kind);
  const first = new Map<string, { name: string; local: Cents; usd: Cents }>();
  const second = new Map<string, { name: string; local: Cents; usd: Cents }>();
  const add = (m: typeof first, [key, name]: readonly [string, string], s: { local: Cents; usd: Cents }) => {
    const t = m.get(key) ?? { name, local: 0, usd: 0 };
    t.local += s.local;
    t.usd += s.usd;
    m.set(key, t);
  };
  let totalLocal = 0;
  let totalUsd = 0;
  for (const e of books.entries) {
    if (e.date < from || e.date > to) continue;
    const s = spending(e, fund);
    if (!s) continue;
    const g = group(e);
    add(first, g.first, s);
    add(second, g.second, s);
    totalLocal += s.local;
    totalUsd += s.usd;
  }
  const slices = (m: typeof first): Slice[] =>
    [...m].map(([key, v]) => ({ key, ...v, share: totalUsd ? v.usd / totalUsd : 0 })).sort((a, b) => b.usd - a.usd);
  return { from, to, totalLocal, totalUsd, byFirst: slices(first), bySecond: slices(second) };
}

/** A pocket of cash still on hand: the authority it was drawn under and, for local, the rate it was changed at. */
export interface CashLot {
  pool: 'COH-LOCAL' | 'COH-USD';
  authorityRef: string;
  rate: number | null;
  available: Cents;
}

/**
 * The order cash lots are spent in — the FIFO rule on ADAs and ADLs (rulebook §6): first in, first out by the date
 * the office RECEIVED the authority, and only then by when the lot's cash arrived. The date a lot was first touched
 * is not enough on its own — a payment that ran ahead of its withdrawal touches the lot before the cash exists, and
 * one withdrawal split across two authorities lands both lots on the same day. Sorting by that date would spend a
 * newer authority's cash into the red while an older authority's lots sat untouched.
 *
 * A lot with no authority, or one whose authority carries no date, goes last: it cannot claim to be older.
 */
export function lotOrder(books: Pick<Books, 'authorities'>) {
  const received = byDateReceived(books);
  return (a: { authorityRef: string; first: string }, b: { authorityRef: string; first: string }): number =>
    received(a.authorityRef, b.authorityRef) || a.first.localeCompare(b.first) || a.authorityRef.localeCompare(b.authorityRef);
}

/** One part of a payment: what it takes from a single lot. */
export interface PaymentPart {
  authorityRef: string;
  rate: number | null;
  amount: Cents;
  /** nothing left on hand: this part runs ahead of the draw that will fund it */
  ahead: boolean;
}

/**
 * How a payment is funded: it takes the oldest lot of its currency first, then the next (rulebook §6), so one
 * receipt can span two authorities. Anything beyond the cash on hand becomes one last part, marked as running ahead.
 */
export function splitPayment(lots: readonly CashLot[], currency: 'LOCAL' | 'USD', amount: Cents, fallback: { rate: number | null; authorityRef: string } | null): PaymentPart[] {
  const pool = currency === 'LOCAL' ? 'COH-LOCAL' : 'COH-USD';
  const parts: PaymentPart[] = [];
  let left = amount;
  for (const lot of lots.filter((l) => l.pool === pool && l.available > 0)) {
    if (left <= 0) break;
    const take = Math.min(lot.available, left);
    parts.push({ authorityRef: lot.authorityRef, rate: lot.rate, amount: take, ahead: false });
    left -= take;
  }
  if (left > 0) parts.push({ authorityRef: fallback?.authorityRef ?? '', rate: fallback?.rate ?? null, amount: left, ahead: true });
  // parts that land on the same authority at the same rate are the same cash: one row, not two
  return parts.reduce<PaymentPart[]>((acc, p) => {
    const last = acc.at(-1);
    if (last && last.authorityRef === p.authorityRef && last.rate === p.rate) {
      last.amount += p.amount;
      // the overflow often lands on the same authority and rate as the last lot; merging the two must not lose
      // the fact that part of it ran past the cash, or nothing downstream can tell (10 Nov 2026)
      last.ahead = last.ahead || p.ahead;
      return acc;
    }
    return [...acc, { ...p }];
  }, []);
}

type Pool = 'COH-LOCAL' | 'COH-USD';
/** The cash pocket an account belongs to: local-currency or USD cash on hand. */
const poolOf = (account: string): Pool | null => (account === 'COH-LOCAL' ? 'COH-LOCAL' : account === 'COH-USD' ? 'COH-USD' : null);

/** A withdrawal that funds spending: its authority and, for local, its rate. */
export interface Funding {
  rate: number | null;
  authorityRef: string;
}

/** Posted movements in the order the cash moved: by date, then by id. */
function postedInCashOrder(books: Books): LedgerEntry[] {
  return books.entries
    .filter((e) => e.status === 'POSTED')
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));
}

/**
 * A sub-account's cash lots as its movements are replayed in date order (rulebook §6): one lot per pool, authority
 * and (local cash only) rate. cashAt and restampPlan both read the cash through this, so they cannot disagree.
 */
function lotReplay(books: Books) {
  const lots = new Map<string, CashLot & { first: string; arrived: boolean }>();
  const lot = (pool: Pool, authorityRef: string, rate: number | null, date: string) => {
    const key = `${pool}|${authorityRef}|${rate ?? ''}`;
    const l = lots.get(key) ?? { pool, authorityRef, rate, available: 0, first: date, arrived: false };
    lots.set(key, l);
    return l;
  };
  return {
    /** cash coming in at the movement's own rate */
    receive(pool: Pool, e: LedgerEntry) {
      const l = lot(pool, e.authorityRef, pool === 'COH-LOCAL' ? e.fxRate : null, e.date);
      // a lot is as old as its cash: a payment that ran ahead of the draw touched it first, but brought nothing
      if (!l.arrived) { l.first = e.date; l.arrived = true; }
      l.available += amountInPool(e, pool);
    },
    /** cash going out of the lot it is charged to */
    take(pool: Pool, authorityRef: string, rate: number | null, amount: Cents, date: string) {
      lot(pool, authorityRef, rate, date).available -= amount;
    },
    /** lots still holding money, oldest first; a cent or less is rounding residue, not cash to spend (rulebook §8.1) */
    open(pool?: Pool) {
      return [...lots.values()].filter((l) => (!pool || l.pool === pool) && l.available > 1).sort(lotOrder(books));
    },
  };
}

/**
 * The cash a sub-account held on a date — each lot's balance from everything dated on or before it — and, per
 * currency, the first withdrawal after that date: spending beyond the cash on hand ran ahead of that draw and takes
 * its authority and rate (Labor Attaché, 16 Sep 2026). A backdated entry is stamped from this, not from today's cash.
 */
export function cashAt(books: Books, fund: string, date: string): { lots: CashLot[]; next: Record<Pool, Funding | null>; lastLocal: Funding | null } {
  const replay = lotReplay(books);
  const next: Record<Pool, Funding | null> = { 'COH-LOCAL': null, 'COH-USD': null };
  let lastLocal: Funding | null = null;
  for (const e of postedInCashOrder(books)) {
    const into = e.toFund === fund ? poolOf(e.toAccount) : null;
    const out = e.fromFund === fund ? poolOf(e.fromAccount) : null;
    if (e.date <= date) {
      if (into) replay.receive(into, e);
      if (out) replay.take(out, e.authorityRef, out === 'COH-LOCAL' ? e.fxRate : null, amountInPool(e, out), e.date);
      if (into === 'COH-LOCAL' && e.type === 'WITHDRAWAL' && e.fxRate) lastLocal = { rate: e.fxRate, authorityRef: e.authorityRef };
    } else if (into && e.type === 'WITHDRAWAL' && !next[into]) {
      next[into] = { rate: into === 'COH-LOCAL' ? e.fxRate : null, authorityRef: e.authorityRef };
    }
  }
  return {
    lots: replay.open().map((l) => ({ pool: l.pool, authorityRef: l.authorityRef, rate: l.rate, available: l.available })),
    next,
    lastLocal,
  };
}

/** The tracker as it stood on a date: the cash a payment dated then could have been paid from. */
export function trackerOn<T extends Pick<Tracker, 'lots' | 'localLot'>>(tracker: T, books: Books, fund: string, date: string): T & { funding: Record<Pool, Funding | null> } {
  const c = cashAt(books, fund, date);
  const onHand = c.lots.find((l) => l.pool === 'COH-LOCAL');
  const ahead = c.next['COH-LOCAL'];
  const localLot = onHand?.rate
    ? { rate: onHand.rate, authorityRef: onHand.authorityRef, provisional: false }
    : ahead?.rate
      ? { rate: ahead.rate, authorityRef: ahead.authorityRef, provisional: false }
      : c.lastLocal?.rate
        ? { rate: c.lastLocal.rate, authorityRef: c.lastLocal.authorityRef, provisional: true }
        /*
         * This sub-account has never drawn local of its own. Keep a rate so the payment can still be recorded, but
         * never another sub-account's authority — the row goes in with none, flagged for one later.
         */
        : tracker.localLot?.rate
          ? { rate: tracker.localLot.rate, authorityRef: '', provisional: true }
          : null;
  const lastUsd = c.lots.findLast((l) => l.pool === 'COH-USD');
  return {
    ...tracker,
    lots: c.lots,
    localLot,
    funding: {
      'COH-LOCAL': ahead ?? (c.lastLocal ? { ...c.lastLocal } : null),
      'COH-USD': c.next['COH-USD'] ?? (lastUsd ? { rate: null, authorityRef: lastUsd.authorityRef } : null),
    },
  };
}

/**
 * Later COH reconciliations that converted cash from the lot a backdated payment spends: that cash was not really
 * left to convert, so the conversion may need to shrink (the 20 Jul reconciliation had to, twice, on 16 Sep 2026).
 */
export function laterConversions(books: Books, fund: string, date: string, parts: readonly PaymentPart[]): string[] {
  const out: string[] = [];
  for (const e of books.entries) {
    if (e.status !== 'POSTED' || e.type !== 'FX_CONVERSION' || e.fromFund !== fund || e.fromAccount !== 'COH-LOCAL' || e.date < date) continue;
    const hit = parts.find((p) => p.rate === e.fxRate && p.authorityRef === e.authorityRef);
    if (hit) out.push(`${e.id} on ${e.date} converted the ${books.localCurrency} ${hit.rate?.toFixed(4) ?? ''} cash on ${e.authorityRef} that this payment spends — it may need to convert ${books.localCurrency} ${(hit.amount / 100).toFixed(2)} less.`);
  }
  return out;
}

/** Cash lots still holding money, in the order they are spent (`lotOrder`). */
/** `keepSpent` keeps the lots that have gone negative: they cannot be paid from, but they are part of the cash. */
function cashLots(books: Books, fund: string, month: string, keepSpent = false): CashLot[] {
  const latest = books.entries.reduce((m, e) => (e.status === 'POSTED' && trackerMoves(e, fund).any && e.month > m ? e.month : m), month);
  return reportData(books, fund, latest).lots
    .filter((l) => (keepSpent ? l.end !== 0 : l.end > 0) && (l.pool === 'COH-LOCAL' || l.pool === 'COH-USD'))
    .sort(lotOrder(books))
    .map((l) => ({ pool: l.pool as 'COH-LOCAL' | 'COH-USD', authorityRef: l.authorityRef, rate: l.rate, available: l.end }));
}

/** The local cash lot spent next (`lotOrder`): the oldest authority's cash that still holds money (rulebook §6). */
function nextLocalLot(books: Books, fund: string, month: string): Tracker['localLot'] {
  const latest = books.entries.reduce((m, e) => (e.status === 'POSTED' && trackerMoves(e, fund).any && e.month > m ? e.month : m), month);
  const lot = reportData(books, fund, latest).lots
    .filter((l) => l.pool === 'COH-LOCAL' && l.end > 0 && l.rate)
    .sort(lotOrder(books))[0];
  if (lot?.rate) return { rate: lot.rate, authorityRef: lot.authorityRef, provisional: false };
  const last = [...books.entries].reverse().find((e) => e.status === 'POSTED' && e.type === 'WITHDRAWAL' && e.toFund === fund && e.toAccount === 'COH-LOCAL' && e.fxRate);
  // nothing on hand: spending runs ahead of the draw, so the last rate is provisional until the cash is drawn
  if (last?.fxRate) return { rate: last.fxRate, authorityRef: last.authorityRef, provisional: true };
  /*
   * This sub-account has never drawn local, so there is no rate of its own to stand in. The payment still happened
   * and staff have to be able to record it (Labor Attaché, 10 Nov 2026), so the latest local rate anywhere in the
   * books stands in and the row is left with no authority and flagged UNASSIGNED. Re-stamping puts both right once
   * the withdrawal that funds it is recorded.
   */
  const anywhere = [...books.entries].reverse().find((e) => e.status === 'POSTED' && e.type === 'WITHDRAWAL' && e.toAccount === 'COH-LOCAL' && e.fxRate);
  return anywhere?.fxRate ? { rate: anywhere.fxRate, authorityRef: '', provisional: true } : null;
}

export function buildTracker(books: Books, opts: { today: string; month?: string; fund: string }): Tracker {
  const config = trackerConfig(books, opts.fund);
  if (!config) throw new Error(`No tracker for ${opts.fund}.`);
  const { fund, kind } = config;
  const todayMonth = opts.today.slice(0, 7);
  const month = opts.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(opts.month) ? opts.month : todayMonth;
  const cards = overviewCards(books).filter((c) => c.fund === fund);
  const sub = subAccountBalances(books).find((s) => s.fund === fund);
  const uacs = new Map(books.uacs.map((u) => [u.id, u]));
  const programs = new Map(books.programs.map((p) => [p.id, p.name]));

  const thisMonth = { month: todayMonth, local: 0, usd: 0, count: 0 };
  const payables = new Map<string, Payable>();
  const spendMonths = new Set<string>([month]);
  const rows: TrackerRow[] = [];

  for (const e of books.entries) {
    const m = trackerMoves(e, fund);
    if (!m.any || e.status === 'VOID') continue;
    const s = spending(e, fund);
    if (s) {
      spendMonths.add(e.date.slice(0, 7));
      if (e.date.startsWith(todayMonth)) {
        thisMonth.local += s.local;
        thisMonth.usd += s.usd;
        thisMonth.count += 1;
      }
    }
    if (e.payor && e.paid === false) {
      const p = payables.get(e.payor) ?? { payor: e.payor, count: 0, local: 0, usd: 0 };
      const owed = owedFor(e, m);
      if (owed.currency === 'LOCAL') p.local += owed.amount; else p.usd += owed.amount;
      p.count += 1;
      payables.set(e.payor, p);
    }
    const u = uacs.get(e.uacsId);
    const paysOut = !!(m.outCash || m.bankPay);
    const af = kind === 'AF' && paysOut ? entryAfClassification(e) : null;
    rows.push({
      entry: e,
      debit: m.inCash ? inPool(e, e.toAccount) : null,
      credit: m.outCash ? inPool(e, e.fromAccount) : m.bankPay ? { amount: e.usd, currency: 'USD' } : null,
      category: u?.name ?? '',
      uacsCode: u?.code ?? '',
      group: kind === 'AF' ? (af?.classification ? afClassificationName(af.classification) : '') : programs.get(e.programId) ?? '',
      subgroup: af?.subclassification ?? '',
    });
  }
  rows.sort((a, b) => (a.entry.date === b.entry.date ? b.entry.id.localeCompare(a.entry.id) : b.entry.date.localeCompare(a.entry.date)));
  const payableList = [...payables.values()].sort((a, b) => a.payor.localeCompare(b.payor));

  return {
    ...config,
    fundName: books.funds.find((f) => f.id === fund)?.name ?? fund,
    dimensions: DIMENSIONS[kind],
    cash: { local: sub?.cohLocal ?? 0, usd: sub?.cohUsd ?? 0, usdEquivalent: sub?.cash ?? 0 },
    notWithdrawn: cards.reduce((a, c) => a + c.notWithdrawn, 0),
    bankRegular: sub?.inRegular ?? 0,
    availableForUtilization: cards.reduce((a, c) => a + c.availableForUtilization, 0),
    thisMonth,
    payables: payableList,
    payablesTotal: payableList.reduce((t, p) => ({ local: t.local + p.local, usd: t.usd + p.usd, count: t.count + p.count }), { local: 0, usd: 0, count: 0 }),
    rows,
    spendMonths: [...spendMonths].sort().reverse(),
    month,
    breakdown: {
      month: breakdown(books, fund, kind, `${month}-01`, lastDayOf(month)),
      ytd: breakdown(books, fund, kind, `${month.slice(0, 4)}-01-01`, lastDayOf(month)),
    },
    lots: cashLots(books, fund, month),
    cashByLot: cashLots(books, fund, month, true),
    localLot: nextLocalLot(books, fund, month),
  };
}

/** One line typed into a tracker: a debit (cash received) or a credit (a payment). */
export interface TrackerInput {
  date: string;
  orNo: string;
  payee: string;
  /** MOOE: the UACS category; AF: ignored — the AF column follows from the classification */
  uacsId: string;
  particulars: string;
  /** MOOE only */
  programId: string;
  /** AF only */
  classification: string;
  subclassification: string;
  ofwBeneficiary: string;
  debit: Cents;
  credit: Cents;
  currency: 'LOCAL' | 'USD';
  payor: string;
  paid: boolean;
  /** blank: the rate of the local cash being spent (payments) */
  fxRate: number | null;
  /** blank: the authority of the local cash being spent (payments); required for cash received */
  authorityRef: string;
}

/**
 * Turns a tracker line into a Ledger entry (rulebook §5):
 * credit → EXPENSE from the sub-account's local or USD cash to outside;
 * debit → WITHDRAWAL into its cash — under an ADL from the VF Collection Fund, under an ADA from the Regular Fund.
 */
export function trackerEntryInput(
  t: TrackerInput,
  tracker: Pick<Tracker, 'fund' | 'localLot' | 'kind' | 'authorityType' | 'withdrawFrom'>,
  lockedMonths: readonly string[] = [],
): { input: EntryInput | null; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const af = tracker.kind === 'AF';
  if ((t.debit > 0) === (t.credit > 0)) errors[t.debit > 0 ? 'credit' : 'debit'] = 'Enter either a debit (cash received) or a credit (a payment).';
  if (t.debit < 0) errors.debit = 'Enter the amount without a minus sign.';
  if (t.credit < 0) errors.credit = 'Enter the amount without a minus sign.';
  if (t.debit > 0 && !t.authorityRef) errors.authorityRef = `Choose the ${tracker.authorityType} the cash was withdrawn under.`;
  let afColumn: string | null = null;
  if (af && t.credit > 0) {
    if (!t.classification) errors.classification = 'Choose the classification.';
    else {
      afColumn = afColumnFor(t.classification, t.subclassification);
      if (!afColumn) errors.subclassification = 'Choose the subclassification.';
    }
  }
  if (Object.keys(errors).length) return { input: null, errors };

  const cash = t.currency === 'LOCAL' ? 'COH-LOCAL' : 'COH-USD';
  const common = {
    // a liquidation month an Admin has locked is already reported: fall to the next one still open
    date: t.date, month: liquidationMonthFor(t.date, lockedMonths), orNo: t.orNo, payee: t.payee, particulars: t.particulars,
    currency: t.currency, docRef: '', stmtLineId: '', notes: '', chargeFund: '',
  };
  if (t.credit > 0) {
    const lot = t.currency === 'LOCAL' ? tracker.localLot : null;
    return {
      errors,
      input: {
        ...common, type: 'EXPENSE', fromFund: tracker.fund, fromAccount: cash, toFund: '', toAccount: 'EXTERNAL', amount: t.credit,
        // no local cash on hand and no rate typed: the rate is provisional until the withdrawal that funds it is recorded
        notes: !t.fxRate && lot?.provisional ? 'FX-PROVISIONAL' : common.notes,
        uacsId: af ? afColumn ?? '' : t.uacsId, programId: af ? '' : t.programId,
        classification: af ? t.classification : '', subclassification: af ? t.subclassification : '',
        ofwBeneficiary: af ? t.ofwBeneficiary : '',
        fxRate: t.fxRate ?? lot?.rate ?? null, authorityRef: t.authorityRef || lot?.authorityRef || '',
        /*
         * Read off the cash unless the person named a rate or an authority, in which case it is theirs to keep.
         * With no authority to read off — no cash on hand and nothing drawn yet — the row is saved anyway and
         * flagged UNASSIGNED, for an authority to be put on it later (Labor Attaché, 10 Nov 2026).
         */
        stamp: t.fxRate || t.authorityRef ? 'PINNED' : (t.authorityRef || lot?.authorityRef) ? 'AUTO' : 'UNASSIGNED',
        payor: t.payor, paid: t.payor ? t.paid : true,
      },
    };
  }
  return {
    errors,
    input: {
      ...common, type: 'WITHDRAWAL', fromFund: tracker.withdrawFrom.fund, fromAccount: tracker.withdrawFrom.account, toFund: tracker.fund,
      toAccount: cash, amount: t.debit, uacsId: '', programId: '', classification: '', subclassification: '', ofwBeneficiary: '',
      fxRate: t.fxRate, authorityRef: t.authorityRef, payor: '', paid: true,
    },
  };
}

/**
 * The entries one payment becomes. A payment larger than the oldest cash lot spills into the next, and each part
 * has to carry the authority and rate of the cash it spent (rulebook §6) — so one receipt can need two rows. The
 * parts share a receipt reference, and reports print them as the single receipt they are.
 *
 * Only payments split, and only when nothing was typed into the rate or authority by hand: a typed rate or
 * authority means the user is saying which cash this came from.
 */
export function trackerEntryInputs(
  t: TrackerInput,
  tracker: Pick<Tracker, 'fund' | 'localLot' | 'lots' | 'kind' | 'authorityType' | 'withdrawFrom'> & { funding: Record<Pool, Funding | null> },
  receipt: string,
  lockedMonths: readonly string[] = [],
): { inputs: EntryInput[]; parts: PaymentPart[]; errors: Record<string, string> } {
  const { input, errors } = trackerEntryInput(t, tracker, lockedMonths);
  if (!input) return { inputs: [], parts: [], errors };
  if (input.type !== 'EXPENSE' || t.fxRate || t.authorityRef) return { inputs: [input], parts: [], errors };

  const pool = t.currency === 'LOCAL' ? 'COH-LOCAL' : 'COH-USD';
  // beyond the cash on hand: the withdrawal that funded it, else (nothing drawn since) the last rate, provisionally
  const fallback = tracker.funding[pool] ?? (t.currency === 'LOCAL' ? tracker.localLot : null);
  const parts = splitPayment(tracker.lots, t.currency, t.credit, fallback);
  const provisional = (p: PaymentPart) => p.ahead && (!p.rate || (t.currency === 'LOCAL' && !!tracker.localLot?.provisional));
  const stamp = (p: PaymentPart, docRef: string) => ({
    ...input,
    amount: p.amount,
    fxRate: p.rate,
    authorityRef: p.authorityRef,
    docRef,
    notes: provisional(p) ? 'FX-PROVISIONAL' : input.notes.replace('FX-PROVISIONAL', '').trim(),
    /*
     * A part that ran past the cash on hand is saved all the same, but the authority on it is a guess — the next
     * withdrawal if one is already recorded, the last one otherwise — so it is flagged for an authority to be put
     * on it properly later (Labor Attaché, 10 Nov 2026). Re-stamping assigns it once the cash is there.
     */
    stamp: (input.stamp === 'PINNED' ? 'PINNED' : p.ahead || !p.authorityRef ? 'UNASSIGNED' : 'AUTO') as 'AUTO' | 'PINNED' | 'UNASSIGNED',
  });
  if (parts.length < 2) return { inputs: parts[0] ? [stamp(parts[0], input.docRef)] : [input], parts, errors };

  // the parts of one receipt, so the reports print them as a single line
  return { errors, parts, inputs: parts.map((p, i) => stamp(p, `${receipt} part ${i + 1}`)) };
}

/** Filters on a tracker page. Every field is optional; blank means "any". */
export interface TrackerFilter {
  /** transaction month, yyyy-mm (the date on the row, not the liquidation month) */
  month?: string;
  payee?: string;
  /** free text over payee, particulars and OR no. */
  q?: string;
}

export const TRACKER_FILTER_KEYS = ['month', 'payee', 'q'] as const;

export const TRACKER_SORTS = ['date', 'payee', 'credit', 'authority', 'payor'] as const;
export type TrackerSort = (typeof TRACKER_SORTS)[number];

/** How each column reads best on first click: dates and amounts biggest first, names A to Z. */
export const TRACKER_SORT_DESC: Readonly<Record<TrackerSort, boolean>> = { date: true, payee: false, credit: true, authority: false, payor: false };

export const isTrackerSort = (s: string): s is TrackerSort => (TRACKER_SORTS as readonly string[]).includes(s);

/**
 * The rows in the order a column was clicked. Ties break on the entry id, always the same way, so paging is stable.
 * Credits are compared by their USD value, so a local-currency payment and a USD one sort against each other; a row with no
 * credit (cash received) goes last whichever way the column points. Sorting by authority (ADL / ADA) keeps the
 * newest entries first inside each authority, and puts rows with none last.
 */
export function sortTrackerRows(
  rows: readonly TrackerRow[],
  sort: TrackerSort = 'date',
  desc: boolean = TRACKER_SORT_DESC[sort],
): TrackerRow[] {
  const blank = '￿'; // a missing name sorts last either way
  const name = (s: string | undefined) => (s ?? '').trim().toLowerCase() || blank;
  const key = (r: TrackerRow): string | number => {
    if (sort === 'payee') return name(r.entry.payee);
    if (sort === 'payor') return name(r.entry.payor);
    if (sort === 'authority') return name(r.entry.authorityRef);
    if (sort === 'credit') return r.entry.usd;
    return r.entry.date;
  };
  const last = (r: TrackerRow) => (sort === 'credit' && !r.credit ? 1 : 0);
  return [...rows].sort((a, b) => {
    const la = last(a);
    const lb = last(b);
    if (la !== lb) return la - lb;
    const ka = key(a);
    const kb = key(b);
    if (ka !== kb) return (ka < kb ? -1 : 1) * (desc ? -1 : 1);
    // inside one payee, authority or payor the newest entry comes first, as on the unsorted list
    if (sort !== 'date' && a.entry.date !== b.entry.date) return a.entry.date < b.entry.date ? 1 : -1;
    return a.entry.id < b.entry.id ? -1 : a.entry.id > b.entry.id ? 1 : 0;
  });
}

/** The rows matching every filter, in the order they came (newest first). */
export function filterTrackerRows(rows: readonly TrackerRow[], f: TrackerFilter): TrackerRow[] {
  const q = f.q?.trim().toLowerCase();
  const payee = f.payee?.trim();
  return rows.filter(({ entry: e }) =>
    (!f.month || e.date.startsWith(f.month)) &&
    (!payee || e.payee === payee) &&
    (!q || [e.payee, e.particulars, e.orNo].some((s) => s.toLowerCase().includes(q))));
}

/** What the filters offer: the months and payees these rows actually have. */
export function trackerFilterOptions(rows: readonly TrackerRow[]): { months: string[]; payees: string[] } {
  const months = new Set<string>();
  const payees = new Set<string>();
  for (const { entry: e } of rows) {
    months.add(e.date.slice(0, 7));
    if (e.payee) payees.add(e.payee);
  }
  return {
    months: [...months].sort().reverse(),
    payees: [...payees].sort((a, b) => a.localeCompare(b)),
  };
}

export interface PayableLine {
  entry: LedgerEntry;
  /** the tracker the line belongs to */
  fund: string;
  fundTitle: string;
  /** what is owed to the payor: local for a payment out of local cash, otherwise the USD value */
  owed: Amount;
}

export interface PayableMonth {
  /** liquidation month, yyyy-mm */
  month: string;
  local: Cents;
  usd: Cents;
  lines: PayableLine[];
}

export interface PayablePayor {
  payor: string;
  local: Cents;
  usd: Cents;
  count: number;
  /** newest liquidation month first */
  months: PayableMonth[];
}

/**
 * What the office owes the staff who paid out of their own pocket, by payor and liquidation month. Lines are the
 * tracker rows with a payor and "paid" unticked — the same rule as the payables card (rulebook §9); an unpaid line
 * has already reduced cash on hand. Drafts are included and carry their status, voided entries are left out.
 */
export function payables(books: Books, opts: { includePaid?: boolean } = {}): PayablePayor[] {
  const byPayor = new Map<string, PayablePayor>();
  for (const config of trackerFunds(books, { includeInactive: true })) {
    for (const e of books.entries) {
      if (e.status === 'VOID' || !e.payor) continue;
      if (e.paid !== false && !opts.includePaid) continue;
      const m = trackerMoves(e, config.fund);
      if (!m.any) continue;
      const owed = owedFor(e, m);
      const p = byPayor.get(e.payor) ?? { payor: e.payor, local: 0, usd: 0, count: 0, months: [] };
      // what is still owed adds up; a line already paid is shown but counts for nothing
      if (e.paid === false) {
        if (owed.currency === 'LOCAL') p.local += owed.amount; else p.usd += owed.amount;
        p.count += 1;
      }
      const month = p.months.find((x) => x.month === e.month) ?? { month: e.month, local: 0, usd: 0, lines: [] };
      if (e.paid === false) {
        if (owed.currency === 'LOCAL') month.local += owed.amount; else month.usd += owed.amount;
      }
      month.lines.push({ entry: e, fund: config.fund, fundTitle: config.title, owed });
      if (!p.months.includes(month)) p.months.push(month);
      byPayor.set(e.payor, p);
    }
  }
  for (const p of byPayor.values()) {
    p.months.sort((a, b) => b.month.localeCompare(a.month));
    for (const m of p.months) m.lines.sort((a, b) => (a.entry.date === b.entry.date ? b.entry.id.localeCompare(a.entry.id) : b.entry.date.localeCompare(a.entry.date)));
  }
  // most owed first, then the payors who are square
  return [...byPayor.values()].sort((a, b) => b.count - a.count || a.payor.localeCompare(b.payor));
}

/** One acknowledgement sheet: a liquidation month on one tracker, and what it still owes each payor. */
export interface AcknowledgementSheet {
  month: string;
  fund: string;
  fundTitle: string;
  local: Cents;
  usd: Cents;
  /** every payor with an unpaid line on the sheet, in the order payables() lists them */
  payors: { payor: string; local: Cents; usd: Cents }[];
}

/**
 * The acknowledgement sheets a payor signs when the office pays them back, from the unpaid lines of payables():
 * the Payables page lists them and the sheet itself prints one, so the two add up the same lines.
 * Newest month first, then by tracker.
 */
export function acknowledgementSheets(payors: readonly PayablePayor[]): AcknowledgementSheet[] {
  const sheets = new Map<string, AcknowledgementSheet & { byPayor: Map<string, { payor: string; local: Cents; usd: Cents }> }>();
  for (const p of payors) {
    for (const m of p.months) {
      for (const l of m.lines) {
        if (l.entry.paid !== false) continue;
        const key = `${m.month}|${l.fund}`;
        const s = sheets.get(key) ?? { month: m.month, fund: l.fund, fundTitle: l.fundTitle, local: 0, usd: 0, payors: [], byPayor: new Map() };
        const o = s.byPayor.get(p.payor) ?? { payor: p.payor, local: 0, usd: 0 };
        if (l.owed.currency === 'LOCAL') { s.local += l.owed.amount; o.local += l.owed.amount; } else { s.usd += l.owed.amount; o.usd += l.owed.amount; }
        s.byPayor.set(p.payor, o);
        sheets.set(key, s);
      }
    }
  }
  return [...sheets.values()]
    .map(({ byPayor, ...s }) => ({ ...s, payors: [...byPayor.values()] }))
    .sort((a, b) => b.month.localeCompare(a.month) || a.fundTitle.localeCompare(b.fundTitle));
}

// ---- re-stamping a month ----

/**
 * The earliest liquidation month re-stamping may change: the first month of the books, or the month after the last
 * locked one. A locked month has been reported and reconciled; it stands as it is, and it still sets the cash the
 * later months start from.
 */
export function restampFrom(books: Pick<Books, 'opensCy' | 'lockedMonths'>): string {
  const first = `${books.opensCy}-01`;
  const lastLocked = [...books.lockedMonths].sort().at(-1);
  const after = lastLocked ? nextMonth(lastLocked) : '';
  return after > first ? after : first;
}

export interface RestampChange {
  id: string;
  date: string;
  month: string;
  payee: string;
  particulars: string;
  /** the payment in the pool's own currency */
  amount: Cents;
  pool: Pool;
  from: { authorityRef: string; fxRate: number | null };
  to: { authorityRef: string; fxRate: number | null };
}

export interface RestampPlan {
  fund: string;
  /** the earliest liquidation month it may change; every later month is settled in the same pass */
  month: string;
  /** false when that month is before the floor, in which case nothing is proposed */
  allowed: boolean;
  /** AUTO payments whose authority or rate should move */
  changes: RestampChange[];
  /** AUTO payments the cash does not cover from a single lot: re-stamping cannot split them, so they are left */
  needSplit: RestampChange[];
  /** AUTO payments already charged to the lot that funded them */
  settled: number;
  /** payments left alone because someone set the rate or authority by hand */
  pinned: number;
  /** payments in other months, applied as they stand so the cash is what it was */
  otherMonths: number;
}

/**
 * Where each payment's cash actually came from, replayed in date order (rulebook §6).
 *
 * Every posted movement is applied in turn, so the lots are exactly what they were on the day. A payment the app
 * stamped itself (AUTO) is re-read off the lots; one somebody pinned by hand, or one in a month before `from`, is
 * applied as it stands — even if that drives a lot negative, which is the signal that spending ran ahead.
 *
 * A payment bigger than the oldest lot holding money needs two rows, and re-stamping will not divide a row that
 * already exists: those are reported in `needSplit` and left alone.
 */
export function restampPlan(books: Books, fund: string, month: string): RestampPlan {
  const allowed = month >= restampFrom(books);
  const plan: RestampPlan = { fund, month, allowed, changes: [], needSplit: [], settled: 0, pinned: 0, otherMonths: 0 };
  const replay = lotReplay(books);
  const take = replay.take;

  for (const e of postedInCashOrder(books)) {
    const into = e.toFund === fund ? poolOf(e.toAccount) : null;
    const out = e.fromFund === fund ? poolOf(e.fromAccount) : null;

    if (into) replay.receive(into, e);
    if (!out) continue;

    const amount = amountInPool(e, out);
    const stored = { authorityRef: e.authorityRef, fxRate: out === 'COH-LOCAL' ? e.fxRate : null };
    const line = {
      id: e.id, date: e.date, month: e.month, payee: e.payee, particulars: e.particulars, amount, pool: out, from: stored,
    };

    // before the month asked for, or below the floor: applied as it stands, never proposed
    if (!allowed || e.month < month) { plan.otherMonths++; take(out, e.authorityRef, stored.fxRate, amount, e.date); continue; }
    if (e.stamp === 'PINNED') { plan.pinned++; take(out, e.authorityRef, stored.fxRate, amount, e.date); continue; }

    const open = replay.open(out);
    // one row is charged to one lot, so the oldest lot that covers the whole payment is the one that funded it.
    // Skipping a lot too small to cover it is right: a few cents of residue funded nothing.
    const first = open.find((l) => l.available >= amount);

    // no single lot covers it: it spans two, and re-stamping will not divide a row that already exists
    if (!first) {
      if (open.length) plan.needSplit.push({ ...line, to: { authorityRef: open[0].authorityRef, fxRate: open[0].rate } });
      else plan.settled++; // nothing on hand at all: the next withdrawal is what funds it, leave it
      take(out, e.authorityRef, stored.fxRate, amount, e.date);
      continue;
    }

    const to = { authorityRef: first.authorityRef, fxRate: first.rate };
    if (to.authorityRef === stored.authorityRef && to.fxRate === stored.fxRate) plan.settled++;
    else plan.changes.push({ ...line, to });
    take(out, to.authorityRef, to.fxRate, amount, e.date);
  }
  return plan;
}
