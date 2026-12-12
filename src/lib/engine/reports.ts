import { afClassificationLabel } from './afClassification';
import { authorityStatus } from './authorities';
import { localToUsd, type Cents } from './money';
import { amountInPool, isBank, isCash, isPayment } from './ledger';
import { findFund, fundCategory, isSystemFund } from './funds';
import { CASH_POOLS, VF_POOL, type Books, type LedgerEntry } from './types';

/** Which templates a sub-account reports on (§8), from its category. AF and MOOE are never mixed. */
export type ReportKind = 'MOOE' | 'AF' | 'OTHER';
export function reportKind(books: Pick<Books, 'funds'>, fund: string): ReportKind {
  const c = fundCategory(findFund(books, fund));
  return c === 'MOOE' || c === 'AF' ? c : 'OTHER';
}

/** Largest CDRec summary difference treated as FX rounding: USD 0.10. */
const FX_ROUNDING_LIMIT: Cents = 10;

/**
 * One row on a report is one receipt (Labor Attaché, 16 Sep 2026). A receipt paid from cash drawn under two
 * authorities is kept as one ledger row per part — each carries its own authority and rate — and the parts share a
 * reference ("SRC AFSG r218 part 1", "… part 2"). This is that reference without the part, or '' when a row stands alone.
 */
const receiptOf = (e: { docRef: string }) => /^(.*?)\s+part\s+\d+$/i.exec(e.docRef)?.[1] ?? '';

/**
 * The lines as the report prints them: the parts of one receipt become a single line carrying the whole receipt.
 * Which authority funded which part stays in the cash-on-hand summary, where the lots are listed.
 */
function byReceipt(lines: CashLine[]): CashLine[] {
  const out: CashLine[] = [];
  const at = new Map<string, CashLine>();
  for (const l of lines) {
    // only parts of the same receipt spending the same pool the same way, and coded the same, are one line
    const key = l.receipt && `${l.receipt}|${l.pool}|${l.direct}|${l.uacsId}`;
    const first = key ? at.get(key) : undefined;
    if (!key || !first) {
      const copy = { ...l };
      out.push(copy);
      if (key) at.set(key, copy);
      continue;
    }
    first.advanceUsd += l.advanceUsd;
    first.inLocal += l.inLocal;
    first.inUsd += l.inUsd;
    first.outLocal += l.outLocal;
    first.outUsd += l.outUsd;
    first.usdValue = (first.usdValue ?? 0) + (l.usdValue ?? 0);
  }
  return out;
}

/** Not zero, but a cent or less either way. */
const isResidue = (v: Cents) => v !== 0 && Math.abs(v) <= 1;

export interface CashLine {
  id: string;
  date: string;
  type: string;
  authorityRef: string;
  orNo: string;
  payee: string;
  particulars: string;
  ofwBeneficiary: string;
  uacsId: string;
  uacsCode: string;
  category: string;
  /** AKSYON Fund classification as printed ("Financial Assistance – Displacement"); '' for other funds */
  classification?: string;
  /** the line's value in USD (a local-currency line at the rate of the cash it came from), for the USD totals */
  usdValue?: Cents;
  /** USD drawn from a bank into cash (the ADVANCES column) */
  advanceUsd: Cents;
  inLocal: Cents;
  inUsd: Cents;
  outLocal: Cents;
  outUsd: Cents;
  /** the cash pool (or bank account, for bank-direct lines) the line moves */
  pool: string;
  /** paid straight from a bank account, not from cash on hand */
  direct: boolean;
  /** the receipt this line belongs to: the parts of one receipt paid from different cash all carry it */
  receipt?: string;
}

/** Cash on hand from one withdrawal: an authority and, for local currency, the rate it was changed at (§6). */
export interface Lot {
  pool: string;
  authorityRef: string;
  rate: number | null;
  first: string;
  start: Cents;
  /** local-currency rounding residue (a cent or less) taken out of cash on hand in the summary, not as a transaction */
  residue?: Cents;
  received: Cents;
  out: Cents;
  end: Cents;
  startUsd: Cents;
  endUsd: Cents;
}

export interface BankPart {
  account: string;
  start: Cents;
  received: Cents;
  out: Cents;
  end: Cents;
}

/**
 * An ADA / ADL behind the sub-account, as it stood at the end of the liquidation month. Undrawn ADL money sits in
 * the VF pool and undrawn ADA money in the Regular Fund, so without this the CDRec never showed what was left to draw.
 */
export interface ReportAuthority {
  ref: string;
  type: string;
  /** kept for the order and the not-yet-issued cut; not printed */
  dateIssued: string;
  /** spent under it: payments out of cash or straight from the bank, less refunds */
  utilized: Cents;
  /** drawn under it and still in hand */
  cashOnHand: Cents;
  /** still to draw: in scope, less withdrawn, less paid straight from the bank */
  unwithdrawn: Cents;
  /**
   * False when the authority belongs to another sub-account and only paid for something here this month (MWRC rent
   * out of a MOOE ADL, say). Its position is that sub-account's business, so it is noted but left out of the total.
   */
  own: boolean;
  /** USD charged to this sub-account against this authority in this month; 0 when it was not used */
  chargedThisMonth: Cents;
}

export interface ReportData {
  fund: string;
  month: string;
  kind: ReportKind;
  /** the local currency's code (SGD, MYR …) */
  currency: string;
  lots: Lot[];
  banks: BankPart[];
  /** the authorities behind the sub-account; absent on reports saved before 12 Oct 2026 */
  authorities?: ReportAuthority[];
  cash: CashLine[];
  direct: CashLine[];
  openingLocal: Cents;
  openingUsd: Cents;
  startUsd: Cents;
  endUsd: Cents;
  receivedFromOutside: Cents;
  paidOut: Cents;
  /**
   * USD rounding from converting each local line on its own (≤ 0.10 either way), added to the movements in the summary
   * so they meet the balance. Not a transaction. Absent on reports saved before 15 Sep 2026.
   */
  fxRounding?: Cents;
  /** start + received − paid + FX rounding − end; 0.00 unless something is wrong */
  difference: Cents;
}

/**
 * Everything the monthly CDRec / CDReg / Summary need for one sub-account and liquidation month (§8).
 * Lines are selected by liquidation month; everything earlier is the opening position.
 *
 * Payments made from the VF Collection Fund (posted on VF-POOL, charged to the ADL's sub-account) are listed as
 * paid direct from the bank. They reduce the undrawn ADL, not a balance the sub-account holds, so they stay out of
 * the lots and the summary check.
 */
export function reportData(books: Books, fund: string, month: string): ReportData {
  const uacs = new Map(books.uacs.map((u) => [u.id, u]));
  const lots = new Map<string, Lot>();
  const banks = new Map<string, BankPart>();
  const cash: CashLine[] = [];
  const direct: CashLine[] = [];
  let receivedFromOutside = 0;
  let paidOut = 0;

  const lotOf = (account: string, e: LedgerEntry): Lot => {
    const pool = account;
    const rate = pool === 'COH-LOCAL' && e.fxRate ? e.fxRate : null;
    const key = `${pool}|${e.authorityRef}|${rate ? rate.toFixed(6) : ''}`;
    let lot = lots.get(key);
    if (!lot) {
      lot = { pool, authorityRef: e.authorityRef, rate, first: e.date, start: 0, received: 0, out: 0, end: 0, startUsd: 0, endUsd: 0 };
      lots.set(key, lot);
    }
    if (e.date < lot.first) lot.first = e.date;
    return lot;
  };
  const bankOf = (account: string): BankPart => {
    let b = banks.get(account);
    if (!b) { b = { account, start: 0, received: 0, out: 0, end: 0 }; banks.set(account, b); }
    return b;
  };
  const line = (e: LedgerEntry, inCash: boolean, outCash: boolean, isDirect: boolean): CashLine => {
    const u = uacs.get(e.uacsId);
    const l: CashLine = {
      id: e.id, date: e.date, type: e.type, authorityRef: e.authorityRef, orNo: e.orNo, payee: e.payee,
      particulars: e.particulars || (e.type === 'WITHDRAWAL' ? `Withdrawal from ${e.fromAccount}${e.authorityRef ? ` (${e.authorityRef})` : ''}` : ''),
      ofwBeneficiary: e.ofwBeneficiary, uacsId: e.uacsId, uacsCode: u?.code ?? '', category: u?.name ?? '',
      classification: afClassificationLabel(e), usdValue: e.usd, receipt: receiptOf(e),
      advanceUsd: 0, inLocal: 0, inUsd: 0, outLocal: 0, outUsd: 0, pool: '', direct: isDirect,
    };
    if (inCash) {
      l.pool = e.toAccount;
      if (e.toAccount === 'COH-LOCAL') l.inLocal = e.local ?? 0; else l.inUsd = e.usd;
      if (isBank(e.fromAccount)) l.advanceUsd = e.usd;
    }
    if (outCash) {
      l.pool = e.fromAccount;
      if (e.fromAccount === 'COH-LOCAL') l.outLocal = e.local ?? 0; else l.outUsd = e.usd;
    }
    if (isDirect) { l.pool = e.fromAccount; l.outUsd = e.usd; }
    return l;
  };

  for (const e of books.entries) {
    if (e.status !== 'POSTED' || e.month > month) continue;

    if (fund !== VF_POOL && e.fromFund === VF_POOL && e.chargeFund === fund && isBank(e.fromAccount) && isPayment(e.type)) {
      if (e.month === month) direct.push(line(e, false, false, true));
      continue;
    }

    const outCash = e.fromFund === fund && isCash(e.fromAccount);
    const inCash = e.toFund === fund && isCash(e.toAccount);
    const outBank = e.fromFund === fund && isBank(e.fromAccount);
    const inBank = e.toFund === fund && isBank(e.toAccount);
    if (!outCash && !inCash && !outBank && !inBank) continue;

    const now = e.month === month && e.type !== 'OPENING_BALANCE';
    const move = (t: { start: Cents; received: Cents; out: Cents }, v: Cents, dir: 'in' | 'out') => {
      if (now) { if (dir === 'in') t.received += v; else t.out += v; }
      else t.start += dir === 'in' ? v : -v;
    };
    if (outCash) move(lotOf(e.fromAccount, e), amountInPool(e, e.fromAccount), 'out');
    if (inCash) move(lotOf(e.toAccount, e), amountInPool(e, e.toAccount), 'in');
    if (outBank) move(bankOf(e.fromAccount), e.usd, 'out');
    if (inBank) move(bankOf(e.toAccount), e.usd, 'in');
    if (!now) continue;

    const fromHere = outCash || outBank;
    const toHere = inCash || inBank;
    if (toHere && !fromHere) receivedFromOutside += e.usd;
    if (fromHere && !toHere) paidOut += e.usd;
    if (inCash || outCash) cash.push(line(e, inCash, outCash, false));
    else if (outBank) direct.push(line(e, false, false, true));
  }

  const order = (a: CashLine, b: CashLine) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  cash.sort(order);
  direct.sort(order);
  const cashRows = byReceipt(cash);
  const directRows = byReceipt(direct);

  const live = (x: { start: Cents; received: Cents; out: Cents }) => x.start !== 0 || x.received !== 0 || x.out !== 0;
  const lotList = [...lots.values()].filter(live).sort((a, b) => {
    const pa = (CASH_POOLS as readonly string[]).indexOf(a.pool);
    const pb = (CASH_POOLS as readonly string[]).indexOf(b.pool);
    if (pa !== pb) return pa - pb;
    if (a.first !== b.first) return a.first < b.first ? -1 : 1;
    return a.authorityRef < b.authorityRef ? -1 : 1;
  });
  let openingLocal = 0;
  let openingUsd = 0;
  let startUsd = 0;
  let endUsd = 0;
  for (const lot of lotList) {
    const local = lot.pool === 'COH-LOCAL';
    // A cent or less left on local cash is rounding from the local↔USD conversion of each line. It is taken out in the
    // summary, not posted as a transaction (Labor Attaché, 15 Sep 2026), so it does not carry into next month either.
    let carried = 0; // residue already taken out in an earlier month's summary
    if (local && isResidue(lot.start)) { carried = lot.start; lot.start = 0; }
    const rawEnd = lot.start + carried + lot.received - lot.out;
    lot.residue = 0;
    if (carried && (rawEnd === 0 || isResidue(rawEnd))) {
      // the residue taken out earlier was spent (or is still there): it is not shown again
      lot.out = lot.received;
      lot.end = 0;
    } else {
      lot.end = rawEnd - carried;
      if (local && isResidue(lot.end)) { lot.residue = lot.end; lot.end = 0; }
    }
    lot.startUsd = local ? localToUsd(lot.start, lot.rate ?? 0) : lot.start;
    lot.endUsd = local ? localToUsd(lot.end, lot.rate ?? 0) : lot.end;
    if (local) openingLocal += lot.start; else openingUsd += lot.start;
    startUsd += lot.startUsd;
    endUsd += lot.endUsd;
  }
  const bankList = [...banks.values()].filter(live);
  for (const b of bankList) {
    b.end = b.start + b.received - b.out;
    startUsd += b.start;
    endUsd += b.end;
  }

  // Each local line is rounded to the cent in USD on its own, the lots at their rate once: a few cents apart. The summary
  // shows that as its own line instead of a difference (Labor Attaché, 15 Sep 2026); anything larger stays a difference.
  const unrounded = startUsd + receivedFromOutside - paidOut - endUsd;
  // `|| 0`: never −0, which a saved copy (JSON) would not keep
  const fxRounding = Math.abs(unrounded) <= FX_ROUNDING_LIMIT ? -unrounded || 0 : 0;

  // the ADAs / ADLs behind this sub-account as at the end of the month: what is authorized and what is left to draw
  const charged = new Map<string, Cents>();
  for (const e of books.entries) {
    if (e.status !== 'POSTED' || e.month !== month || !e.authorityRef) continue;
    if (e.fromFund !== fund && e.toFund !== fund && e.chargeFund !== fund) continue;
    charged.set(e.authorityRef, (charged.get(e.authorityRef) ?? 0) + e.usd);
  }
  // "this sub-account's authority" = it has a line for this fund; s.fund is only the largest line's fund
  const ownRefs = new Set(books.lines.filter((l) => l.fund === fund).map((l) => l.ref));
  const issued = new Map(books.authorities.map((a) => [a.ref, a.dateIssued]));
  const received = new Map(books.authorities.map((a) => [a.ref, a.dateReceived || a.dateIssued]));
  const authorities: ReportAuthority[] = authorityStatus(books, books.opensCy, month)
    .map((s) => ({
      status: s,
      own: ownRefs.has(s.ref) || (!ownRefs.size && s.fund === fund),
      chargedThisMonth: charged.get(s.ref) ?? 0,
      dateIssued: issued.get(s.ref) ?? '',
    }))
    // not yet issued at the end of the month: it was not an authority the office held then. A blank date is kept,
    // since several older ADLs carry none.
    .filter((x) => !(x.dateIssued && x.dateIssued.slice(0, 7) > month))
    .filter((x) => (x.own && (x.status.inScope !== 0 || x.status.withdrawn !== 0 || x.status.paidBank !== 0)) || x.chargedThisMonth !== 0)
    .map(({ status: s, own, chargedThisMonth, dateIssued }) => ({
      ref: s.ref, type: s.type, dateIssued,
      utilized: s.spent, cashOnHand: s.cashOnHand, unwithdrawn: s.unwithdrawn,
      own, chargedThisMonth,
    }))
    // oldest received first: the order the cash is taken in (rulebook §6), so it reads with the lot table above
    .sort((a, b) => (received.get(a.ref) || '9999').localeCompare(received.get(b.ref) || '9999') || a.ref.localeCompare(b.ref));

  return {
    fund, month, kind: reportKind(books, fund), currency: books.localCurrency, lots: lotList.filter((l) => live(l) || l.residue), banks: bankList,
    authorities,
    cash: cashRows, direct: directRows, openingLocal, openingUsd,
    startUsd, endUsd, receivedFromOutside, paidOut, fxRounding, difference: unrounded + fxRounding,
  };
}

/** Sub-accounts with something to report in a liquidation month (never the built-in ones). */
export function activeFunds(books: Books, month: string): string[] {
  const seen = new Set<string>();
  for (const e of books.entries) {
    if (e.status !== 'POSTED' || e.type === 'OPENING_BALANCE' || e.month !== month) continue;
    if (isCash(e.fromAccount)) seen.add(e.fromFund);
    if (isCash(e.toAccount)) seen.add(e.toFund);
    if (isBank(e.fromAccount) && !isCash(e.toAccount) && isPayment(e.type)) seen.add(e.fromFund === VF_POOL ? e.chargeFund : e.fromFund);
  }
  return [...seen].filter((f) => f && !isSystemFund(f)).sort();
}
