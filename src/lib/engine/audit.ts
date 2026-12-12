import type { Cents } from './money';
import { isBank, isCash, isPayment } from './ledger';
import type { OverviewCard } from './overview';
import { VF_POOL, type Books, type LedgerEntry } from './types';

/**
 * The Audit view's USD rule (Labor Attaché, 25 Nov 2026): take each line's USD from the FIFO lot that funded it,
 * and give the line that empties the lot whatever USD is left. A fully spent lot then contributes exactly the USD
 * its withdrawal cost, so nothing drifts and the view needs no FX-rounding line.
 *
 * The reports do it the other way — each local-currency line converted on its own and rounded — which is why a
 * CDRec carries "Add / (less): FX rounding": a few cents a lot on a lot with many lines. Lots with one or two lines
 * never drift at all, which is the signature of per-line rounding rather than a wrong rate.
 *
 * The consequence to keep in mind: one line's USD here can sit a cent away from the same line's USD on its CDRec.
 * That is the point of the rule, not a fault in it — but it means the two are not expected to agree to the cent.
 */

/** A lot as the tracker knows it: the local currency it received and the USD its withdrawal cost. */
export interface LotTotals {
  local: Cents;
  usd: Cents;
}

/**
 * Splits a lot's USD across the local amounts drawn from it, in order. Σ of the result is exactly `lot.usd` once the
 * draws have taken all of `lot.local`; until then it is the lot's USD less what is still unspent.
 *
 * `draws` must be in the order the money left the lot — FIFO order — because the residue lands on the last one.
 */
export function allocateLotUsd(lot: LotTotals, draws: readonly Cents[]): Cents[] {
  if (lot.local <= 0) return draws.map(() => 0);
  let localLeft = lot.local;
  let usdLeft = lot.usd;
  return draws.map((local) => {
    // the draw that empties the lot (or overshoots it) takes the rest of the USD, residue and all
    if (local >= localLeft) {
      const usd = usdLeft;
      localLeft = 0;
      usdLeft = 0;
      return usd;
    }
    const usd = Math.round((local * lot.usd) / lot.local);
    localLeft -= local;
    usdLeft -= usd;
    return usd;
  });
}

/** A line of an Audit register, in USD only: no local currency, no rate, no drift. */
export interface AuditRegisterRow {
  /** transaction date, or the month for an aggregated expense row */
  date: string;
  reference: string;
  kind: 'OPENING' | 'CREDIT' | 'WITHDRAWAL' | 'LIQUIDATION';
  received: Cents;
  withdrawn: Cents;
  liquidated: Cents;
  /** running, after this row */
  cashOnHand: Cents;
  /** running: the sub-account's money still in a bank, Regular Fund and VF Collection Fund pooled */
  bank: Cents;
  /** running: bank + cash */
  balance: Cents;
}

export interface AuditRegister {
  fund: string;
  name: string;
  year: string;
  rows: AuditRegisterRow[];
  totals: { received: Cents; withdrawn: Cents; liquidated: Cents };
  ending: { cashOnHand: Cents; bank: Cents; balance: Cents };
  /** years that hold anything for this sub-account, so the view can offer only those */
  yearsWithData: string[];
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthTitle = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)} Liquidation`;
const order = (a: { date: string; id: string }, b: { date: string; id: string }) =>
  (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1);

/** Which sub-account a payment is charged to: an ADL payment leaves the VF pool but belongs to the sub-account. */
const chargedTo = (e: LedgerEntry) => (e.fromFund === VF_POOL ? e.chargeFund || e.fromFund : e.fromFund);

/**
 * Each cash payment's USD under the lot-residue rule. local payments are re-valued from the lot that funded them so
 * a spent lot ties exactly; USD-pool payments are already USD and pass through untouched.
 */
function cashUsdByEntry(books: Books, fund: string): Map<string, Cents> {
  const posted = books.entries.filter((e) => e.status === 'POSTED').sort(order);
  // lot totals: what each local lot received, in local and in the USD its withdrawal cost
  const lots = new Map<string, LotTotals>();
  const lotKey = (authorityRef: string, rate: number | null) => `${authorityRef}|${rate ?? ''}`;
  for (const e of posted) {
    if (e.toFund !== fund || e.toAccount !== 'COH-LOCAL') continue;
    const k = lotKey(e.authorityRef, e.fxRate ?? null);
    const l = lots.get(k) ?? { local: 0, usd: 0 };
    l.local += e.local ?? 0;
    l.usd += e.usd;
    lots.set(k, l);
  }
  // the local drawn from each lot, in the order it left
  const draws = new Map<string, { id: string; local: Cents }[]>();
  const out = new Map<string, Cents>();
  for (const e of posted) {
    if (!isPayment(e.type) || !isCash(e.fromAccount) || chargedTo(e) !== fund) continue;
    if (e.fromAccount !== 'COH-LOCAL') { out.set(e.id, e.usd); continue; }
    const k = lotKey(e.authorityRef, e.fxRate ?? null);
    draws.set(k, [...(draws.get(k) ?? []), { id: e.id, local: e.local ?? 0 }]);
  }
  for (const [k, list] of draws) {
    const lot = lots.get(k);
    // a payment charged ahead of the draw that funds it has no lot yet: leave its USD as recorded
    if (!lot) { for (const d of list) out.set(d.id, 0); continue; }
    const usd = allocateLotUsd(lot, list.map((d) => d.local));
    list.forEach((d, i) => out.set(d.id, usd[i]));
  }
  // anything still unset keeps the USD on the row
  for (const e of posted) {
    if (!isPayment(e.type) || !isCash(e.fromAccount) || chargedTo(e) !== fund) continue;
    if (!out.has(e.id) || (out.get(e.id) === 0 && e.usd !== 0 && !draws.has(lotKey(e.authorityRef, e.fxRate ?? null)))) out.set(e.id, e.usd);
  }
  return out;
}

/**
 * The Audit register for one sub-account and year: credits as the ADA/ADL lines, each withdrawal, and the month's
 * expenses as one aggregated USD row (Labor Attaché, 25 Nov 2026). USD only — the local currency and the rate are
 * the backend's business. The bank accounts are pooled, so `bank` is simply what the authorities have not yet paid
 * out: received less withdrawn less what was paid straight from the bank.
 *
 * A month with nothing in it is skipped rather than shown as zeros, as the office's own sheet does.
 *
 * A loan between sub-accounts never appears (Labor Attaché, 25 Nov 2026): it is cash management, not an authority
 * event. FUND_TRANSFER and FX_CONVERSION are left out of the rows AND out of the running balance, which is the
 * correct accounting as well as the requested display — money a fund has lent is still its own, held as a
 * receivable rather than as cash, so its authority position does not move. The consequence to disclose on the page:
 * while a loan is outstanding, "cash on hand" here is authority drawn and not yet liquidated, not the notes in the
 * drawer.
 */
export function auditRegister(books: Books, fund: string, year: string): AuditRegister {
  const name = books.funds.find((f) => f.id === fund)?.name ?? fund;
  const posted = books.entries.filter((e) => e.status === 'POSTED');
  const cashUsd = cashUsdByEntry(books, fund);
  const inYear = (date: string) => date.slice(0, 4) === year;

  type Pending = { date: string; id: string; row: Omit<AuditRegisterRow, 'cashOnHand' | 'bank' | 'balance'> };
  const pending: Pending[] = [];

  // credits — an ADA lands money in the Regular Fund, so it is an entry; an ADL is a commitment with no inbound movement,
  // so its credit is the authority line itself, dated by when the office received it
  const authorities = new Map(books.authorities.map((a) => [a.ref, a]));
  for (const e of posted) {
    if (e.type !== 'REMITTANCE' || e.toFund !== fund || !isBank(e.toAccount) || !inYear(e.date)) continue;
    pending.push({ date: e.date, id: e.id, row: { date: e.date, reference: e.authorityRef || e.particulars, kind: 'CREDIT', received: e.usd, withdrawn: 0, liquidated: 0 } });
  }
  // An opening balance IS authority already drawn before the year, so a carried line must not credit it a second
  // time: a carried ADL whose cash was already drawn sits in opening cash, and crediting it in full would count
  // every cent of it twice.
  const drawnBefore = new Map<string, Cents>();
  for (const e of posted) {
    if (e.type !== 'OPENING_BALANCE' || e.toFund !== fund || !e.authorityRef || !inYear(e.date)) continue;
    drawnBefore.set(e.authorityRef, (drawnBefore.get(e.authorityRef) ?? 0) + e.usd);
  }
  const adlByRef = new Map<string, Cents>();
  for (const l of books.lines) {
    if (l.fund !== fund || String(l.appliesCy) !== year) continue;
    const a = authorities.get(l.ref);
    if (!a || a.type !== 'ADL' || a.status === 'SUPERSEDED') continue;
    adlByRef.set(l.ref, (adlByRef.get(l.ref) ?? 0) + l.amount);
  }
  for (const [ref, amount] of adlByRef) {
    const a = authorities.get(ref);
    const got = a?.dateReceived || a?.dateIssued || '';
    // a line applying to this year whose ADL arrived earlier was carried in, so it belongs on 1 January rather
    // than being dropped: leaving it out would put the bank in the red and leave the sub-account with no credit
    const carried = !(got && inYear(got));
    const drawn = carried ? (drawnBefore.get(ref) ?? 0) : 0;
    const received = amount - drawn;
    if (received === 0) continue;
    const date = carried ? `${year}-01-01` : got;
    const money = (cents: Cents) => (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const reference = !carried ? ref
      : drawn ? `${ref} (carried into ${year}, less ${money(drawn)} already drawn)`
        : `${ref} (carried into ${year})`;
    pending.push({ date, id: ref, row: { date, reference, kind: 'CREDIT', received, withdrawn: 0, liquidated: 0 } });
  }

  // withdrawals: bank to this sub-account's cash
  for (const e of posted) {
    if (e.type !== 'WITHDRAWAL' || e.toFund !== fund || !isCash(e.toAccount) || !inYear(e.date)) continue;
    pending.push({ date: e.date, id: e.id, row: { date: e.date, reference: e.authorityRef || e.particulars, kind: 'WITHDRAWAL', received: 0, withdrawn: e.usd, liquidated: 0 } });
  }

  // one aggregated expense row per liquidation month, cash and bank-direct together
  const byMonth = new Map<string, { cash: Cents; bank: Cents }>();
  for (const e of posted) {
    if (!isPayment(e.type) || chargedTo(e) !== fund || !inYear(e.month ? `${e.month}-01` : e.date)) continue;
    const bucket = byMonth.get(e.month) ?? { cash: 0, bank: 0 };
    if (isCash(e.fromAccount)) bucket.cash += cashUsd.get(e.id) ?? e.usd;
    else if (isBank(e.fromAccount)) bucket.bank += e.usd;
    byMonth.set(e.month, bucket);
  }
  for (const [month, b] of byMonth) {
    if (b.cash === 0 && b.bank === 0) continue;
    // sorts after everything dated inside the month
    pending.push({ date: `${month}-31`, id: `~${month}`, row: { date: month, reference: monthTitle(month), kind: 'LIQUIDATION', received: 0, withdrawn: 0, liquidated: b.cash + b.bank } });
  }

  // opening: everything before this year, plus the opening-balance entries
  let cashOnHand = 0;
  let bank = 0;
  for (const e of posted) {
    const before = e.type === 'OPENING_BALANCE' ? inYear(e.date) : e.date.slice(0, 4) < year;
    if (!before) continue;
    if (e.toFund === fund && isCash(e.toAccount)) cashOnHand += e.usd;
    if (e.fromFund === fund && isCash(e.fromAccount)) cashOnHand -= e.usd;
    if (e.toFund === fund && isBank(e.toAccount)) bank += e.usd;
    if (e.fromFund === fund && isBank(e.fromAccount)) bank -= e.usd;
  }
  const rows: AuditRegisterRow[] = [];
  if (cashOnHand !== 0 || bank !== 0) {
    rows.push({ date: `${year}-01-01`, reference: `Balance brought forward, 1 January ${year}`, kind: 'OPENING', received: 0, withdrawn: 0, liquidated: 0, cashOnHand, bank, balance: bank + cashOnHand });
  }

  const totals = { received: 0, withdrawn: 0, liquidated: 0 };
  for (const p of pending.sort(order)) {
    const r = p.row;
    bank += r.received - r.withdrawn;
    cashOnHand += r.withdrawn;
    totals.received += r.received;
    totals.withdrawn += r.withdrawn;
    totals.liquidated += r.liquidated;
    if (r.kind === 'LIQUIDATION') {
      const b = byMonth.get(r.date) ?? { cash: 0, bank: 0 };
      cashOnHand -= b.cash;
      bank -= b.bank;
    }
    rows.push({ ...r, cashOnHand, bank, balance: bank + cashOnHand });
  }

  const years = new Set<string>();
  for (const e of posted) {
    if (e.fromFund === fund || e.toFund === fund || e.chargeFund === fund) years.add(e.date.slice(0, 4));
  }
  return {
    fund, name, year, rows, totals,
    ending: { cashOnHand, bank, balance: bank + cashOnHand },
    yearsWithData: [...years].sort(),
  };
}

/**
 * Every calendar year the ledger holds something for, so the Audit view's dropdown offers only real years. A year
 * with no entries is left out rather than offered and then shown empty.
 */
export function auditYears(books: Books): string[] {
  const years = new Set<string>();
  for (const e of books.entries) if (e.status === 'POSTED') years.add(e.date.slice(0, 4));
  return [...years].sort();
}

/** One line per sub-account, with its fund sources pooled: the Audit view is about authorities, not bank accounts. */
export interface AuditLine {
  fund: string;
  name: string;
  authorityType: string;
  totalAuthority: number;
  withdrawn: number;
  utilized: number;
  cashOnHand: number;
  bank: number;
  balance: number;
}

/**
 * The Regular Fund and VF Collection Fund positions of a sub-account are pooled: the Audit view answers
 * "what was authorised and how much of it was liquidated", so the account the money sits in does not divide the
 * line. The two accounts stay separate only in the bank reconciliation, which is bank accounting by definition.
 */
export function auditLines(cards: readonly OverviewCard[]): AuditLine[] {
  const by = new Map<string, AuditLine>();
  for (const c of cards) {
    const line = by.get(c.fund) ?? {
      fund: c.fund, name: c.name, authorityType: '', totalAuthority: 0, withdrawn: 0,
      utilized: 0, cashOnHand: 0, bank: 0, balance: 0,
    };
    const types = new Set([...line.authorityType.split('/').filter(Boolean), ...(c.authorityType ? [c.authorityType] : [])]);
    line.authorityType = [...types].sort().join('/');
    line.totalAuthority += c.totalAuthority;
    line.utilized += c.spent;
    line.cashOnHand += c.cashOnHand;
    line.bank += c.bank;
    line.balance += c.allInBalance;
    // withdrawn out of the authority = what is no longer sitting undrawn in a bank
    line.withdrawn += c.totalAuthority - c.notWithdrawn;
    by.set(c.fund, line);
  }
  return [...by.values()]
    .filter((l) => l.totalAuthority !== 0 || l.utilized !== 0 || l.cashOnHand !== 0 || l.bank !== 0 || l.balance !== 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}
