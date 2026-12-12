import type { Cents } from './money';
import { bankAccounts, isBank, isCash, isPayment } from './ledger';
import { poolBalances } from './balances';
import { VF_POOL, type Books } from './types';


export interface AuthorityStatus {
  ref: string;
  type: string;
  status: string;
  purpose: string;
  /** the sub-account the authority funds (its largest line) */
  fund: string;
  bankAccount: string;
  authorized: Cents;
  inScope: Cents;
  withdrawn: Cents;
  paidBank: Cents;
  paidCash: Cents;
  spent: Cents;
  returned: Cents;
  unwithdrawn: Cents;
  cashOnHand: Cents;
  liquidated: Cents;
  unliquidated: Cents;
  /** set when the books say OPEN but the rule closes it: 'FULLY_WITHDRAWN' = an ADL with nothing left to withdraw */
  closedReason: '' | 'FULLY_WITHDRAWN';
}

/**
 * An ADL is closed once it is fully withdrawn (unwithdrawn = 0): nothing more can be drawn against it.
 * Cash already drawn stays on the card until spent. An overdrawn ADL (unwithdrawn < 0) stays OPEN so C6 keeps flagging it.
 * Derived, not stored — a refund or a new line reopens it on its own.
 */
function closeWhenFullyWithdrawn(s: AuthorityStatus): void {
  if (s.type === 'ADL' && s.status === 'OPEN' && s.inScope > 0 && s.unwithdrawn === 0) {
    s.status = 'CLOSED';
    s.closedReason = 'FULLY_WITHDRAWN';
  }
}

/**
 * Authority status per rulebook §4:
 *   in_scope = unwithdrawn + cash_on_hand + spent + returned
 * in_scope counts AuthorityLines with applies_cy >= the year the Ledger opens, and never a SUPERSEDED authority.
 * withdrawn includes opening cash (OPENING_BALANCE into a cash pool) carrying the authority.
 * Payments count by the account they left; REFUNDs into the same kind of account reduce them.
 *
 * `throughMonth` (yyyy-mm) stops at the end of a liquidation month, for a report filed after the month closed: a
 * withdrawal liquidated in October must not change what was undrawn at the end of September (Labor Attaché,
 * 12 Oct 2026). in_scope is a whole-year figure from the authority lines, so it is not cut.
 */
/**
 * Authorities are used first in, first out by the date they were received, else the date issued; one with neither
 * goes last (rulebook §6). Compares two authority refs by that date alone: each caller adds its own tie-breaks.
 */
export function byDateReceived(books: Pick<Books, 'authorities'>): (a: string, b: string) => number {
  const received = new Map(books.authorities.map((x) => [x.ref, x.dateReceived || x.dateIssued]));
  const date = (ref: string) => received.get(ref) || '9999-99-99';
  return (a, b) => date(a).localeCompare(date(b));
}

export function authorityStatus(books: Books, ledgerOpensCy = books.opensCy, throughMonth?: string): AuthorityStatus[] {
  const byRef = new Map<string, AuthorityStatus>();
  for (const a of books.authorities) {
    byRef.set(a.ref, {
      ref: a.ref, type: a.type, status: a.status, purpose: a.purpose, fund: '', bankAccount: a.bankAccount,
      authorized: a.authorized, inScope: 0, withdrawn: 0, paidBank: 0, paidCash: 0, spent: 0, returned: 0,
      unwithdrawn: 0, cashOnHand: 0, liquidated: 0, unliquidated: 0, closedReason: '',
    });
  }
  const fundWeight = new Map<string, Map<string, Cents>>();
  for (const l of books.lines) {
    const s = byRef.get(l.ref);
    if (!s) continue;
    const w = fundWeight.get(l.ref) ?? new Map<string, Cents>();
    w.set(l.fund, (w.get(l.fund) ?? 0) + Math.abs(l.amount) + (l.appliesCy >= ledgerOpensCy ? 1e12 : 0));
    fundWeight.set(l.ref, w);
    if (l.appliesCy >= ledgerOpensCy && s.status !== 'SUPERSEDED') s.inScope += l.amount;
  }
  for (const [ref, w] of fundWeight) {
    const s = byRef.get(ref)!;
    s.fund = [...w.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }
  for (const e of books.entries) {
    if (e.status !== 'POSTED' || !e.authorityRef) continue;
    if (throughMonth && e.month > throughMonth) continue;
    const s = byRef.get(e.authorityRef);
    if (!s) continue;
    if (e.type === 'WITHDRAWAL') s.withdrawn += e.usd;
    else if (e.type === 'OPENING_BALANCE' && isCash(e.toAccount)) s.withdrawn += e.usd;
    else if (isPayment(e.type)) {
      if (isBank(e.fromAccount)) s.paidBank += e.usd;
      else if (isCash(e.fromAccount)) s.paidCash += e.usd;
    } else if (e.type === 'REFUND') {
      if (isBank(e.toAccount)) s.paidBank -= e.usd;
      else if (isCash(e.toAccount)) s.paidCash -= e.usd;
    } else if (e.type === 'RETURN_TO_VF') s.returned += e.usd;
  }
  // liquidations carry no date in the books, so `throughMonth` cannot cut them: liquidated / unliquidated are
  // always as they stand today, and the CDRec does not print them.
  for (const q of books.liquidations) {
    const s = byRef.get(q.ref);
    if (s && q.status !== 'VOID') s.liquidated += q.amountUsd;
  }
  for (const s of byRef.values()) {
    s.spent = s.paidBank + s.paidCash;
    s.unwithdrawn = s.inScope - s.withdrawn - s.paidBank - s.returned;
    s.cashOnHand = s.withdrawn - s.paidCash;
    s.unliquidated = s.authorized - s.liquidated - s.returned;
    closeWhenFullyWithdrawn(s);
  }
  return [...byRef.values()];
}

/** Undrawn ADL per sub-account: the unwithdrawn part of every OPEN ADL (money still in the VF pool). */
export function adlUndrawnByFund(statuses: readonly AuthorityStatus[]): Map<string, Cents> {
  const out = new Map<string, Cents>();
  for (const s of statuses) {
    if (s.type !== 'ADL' || s.status !== 'OPEN') continue;
    out.set(s.fund, (out.get(s.fund) ?? 0) + s.unwithdrawn);
  }
  return out;
}

export interface FreeToCommit {
  /** VF-POOL's own balance in the VF Collection Fund (excludes interest booked to INT-ADJ) */
  vfPool: Cents;
  undrawn: Cents;
  free: Cents;
  /** the same with overdrawn ADL sub-accounts counted as zero (a pending decision of the Labor Attaché) */
  undrawnFloored: Cents;
  freeFloored: Cents;
}

/** Free to commit = VF-POOL balance in the VF Collection Fund − Σ undrawn ADL. */
export function freeToCommit(books: Books, statuses: readonly AuthorityStatus[], through?: string): FreeToCommit {
  const pools = poolBalances(books.entries, through);
  const vfPool = bankAccounts(books, 'VF').reduce((a, account) => a + (pools.get(`${VF_POOL}@${account}`)?.usd ?? 0), 0);
  let undrawn = 0;
  let undrawnFloored = 0;
  for (const v of adlUndrawnByFund(statuses).values()) {
    undrawn += v;
    undrawnFloored += Math.max(0, v);
  }
  return { vfPool, undrawn, free: vfPool - undrawn, undrawnFloored, freeFloored: vfPool - undrawnFloored };
}
