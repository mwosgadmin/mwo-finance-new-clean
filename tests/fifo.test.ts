/**
 * Cash lots are spent first in, first out by the date the authority was RECEIVED (Labor Attaché, 2 Dec 2026).
 * Synthetic books only, so this runs without the office's fixtures.
 */
import { describe, expect, it } from 'vitest';
import { cashAt, lotOrder, restampPlan, splitPayment, toCents, type Books } from '../src/lib/engine';

const c = toCents;
type Entry = Books['entries'][number];

const entry = (over: Partial<Entry>): Entry => ({
  id: 'X', date: '2026-10-01', month: '2026-10', type: 'EXPENSE', status: 'POSTED', authorityRef: '', fromFund: '', fromAccount: '',
  toFund: '', toAccount: '', chargeFund: '', currency: 'LOCAL', amount: 0, fxRate: null, usd: 0, local: null, orNo: '', payee: '', particulars: '',
  ofwBeneficiary: '', uacsId: '', programId: '', docRef: '', stmtLineId: '', notes: '', stamp: 'AUTO', ...over,
});
const draw = (id: string, date: string, ref: string, rate: number, local: number) =>
  entry({ id, date, month: date.slice(0, 7), type: 'WITHDRAWAL', authorityRef: ref, fromFund: 'AF', fromAccount: 'MOOE-BANK', toFund: 'AF', toAccount: 'COH-LOCAL', fxRate: rate, amount: c(local), local: c(local), usd: Math.round(c(local) / rate) });
const pay = (id: string, date: string, ref: string, rate: number, local: number, over: Partial<Entry> = {}) =>
  entry({ id, date, month: date.slice(0, 7), authorityRef: ref, fromFund: 'AF', fromAccount: 'COH-LOCAL', toAccount: 'EXTERNAL', fxRate: rate, amount: c(local), local: c(local), usd: Math.round(c(local) / rate), ...over });

const authority = (ref: string, dateReceived: string, dateIssued = ''): Books['authorities'][number] =>
  ({ ref, type: 'ADA', docNo: '', dateIssued, dateReceived, bankAccount: 'MOOE-BANK', purpose: '', authorized: c(50000), status: 'OPEN' });

const books = (entries: Entry[], authorities = [authority('ADA-OLD', '2026-05-02'), authority('ADA-NEW', '2026-10-19')]): Books => ({
  entries, authorities, statements: [], lines: [], funds: [], uacs: [], accounts: [], controlTotals: [], liquidations: [], programs: [], lockedMonths: [],
  opensCy: 2026, localCurrency: 'SGD',
});

describe('cash lots are spent by the date the authority was received', () => {
  it('orders by date received, then by when the cash arrived, with an undated authority last', () => {
    const order = lotOrder({ authorities: [authority('B', '2026-10-19'), authority('A', '2026-05-02'), authority('ISSUED-ONLY', '', '2026-07-01')] });
    const lots = [
      { authorityRef: 'B', first: '2026-01-01' },
      { authorityRef: '', first: '2026-01-01' },
      { authorityRef: 'A', first: '2026-11-19' },
      { authorityRef: 'ISSUED-ONLY', first: '2026-03-01' },
      { authorityRef: 'A', first: '2026-10-27' },
    ];
    expect(lots.sort(order).map((l) => `${l.authorityRef}@${l.first}`)).toEqual([
      'A@2026-10-27', 'A@2026-11-19', 'ISSUED-ONLY@2026-03-01', 'B@2026-01-01', '@2026-01-01',
    ]);
  });

  it('one withdrawal split across two authorities: the older authority’s part is spent first', () => {
    // the 27 Oct 2026 draw: the last of the older ADA and the first of the new one, same day, same rate
    const b = books([draw('W-2', '2026-10-27', 'ADA-NEW', 1.2695, 20177.43), draw('W-1', '2026-10-27', 'ADA-OLD', 1.2695, 5212.57)]);
    const lots = cashAt(b, 'AF', '2026-10-28').lots;
    expect(lots.map((l) => l.authorityRef)).toEqual(['ADA-OLD', 'ADA-NEW']);
    const parts = splitPayment(lots, 'LOCAL', c(6000), null);
    expect(parts).toEqual([
      { authorityRef: 'ADA-OLD', rate: 1.2695, amount: c(5212.57), ahead: false },
      { authorityRef: 'ADA-NEW', rate: 1.2695, amount: c(787.43), ahead: false },
    ]);
  });

  it('a lot touched early by a payment that ran ahead does not jump the queue', () => {
    // ADA-NEW's lot was first touched in September by a pre-financed payment; ADA-OLD's cash arrived in October
    const b = books([
      pay('P-AHEAD', '2026-09-10', 'ADA-NEW', 1.27, 100),
      draw('W-OLD', '2026-10-05', 'ADA-OLD', 1.26, 1000),
      draw('W-NEW', '2026-10-06', 'ADA-NEW', 1.27, 1000),
    ]);
    expect(cashAt(b, 'AF', '2026-10-07').lots.map((l) => l.authorityRef)).toEqual(['ADA-OLD', 'ADA-NEW']);
  });

  it('within one authority, a lot charged ahead of its draw is still younger than cash already in hand', () => {
    const b = books([
      pay('P-AHEAD', '2026-07-14', 'ADA-OLD', 1.2695, 1.4),
      draw('W-AUG', '2026-08-17', 'ADA-OLD', 1.268, 1000),
      draw('W-OCT', '2026-10-27', 'ADA-OLD', 1.2695, 1000),
    ]);
    expect(cashAt(b, 'AF', '2026-10-28').lots.map((l) => l.rate)).toEqual([1.268, 1.2695]);
    const plan = restampPlan(books([...b.entries, pay('P-2', '2026-10-28', 'ADA-OLD', 1.268, 300)]), 'AF', '2026-10');
    expect(plan.changes).toEqual([]);
  });

  it('re-stamping moves a payment off the newer authority while the older one still holds cash', () => {
    const b = books([
      draw('W-NEW', '2026-10-05', 'ADA-NEW', 1.27, 1000),
      draw('W-OLD', '2026-10-06', 'ADA-OLD', 1.26, 1000),
      pay('P-1', '2026-10-07', 'ADA-NEW', 1.27, 400),
    ]);
    const plan = restampPlan(b, 'AF', '2026-10');
    expect(plan.changes.map((x) => [x.id, x.to])).toEqual([['P-1', { authorityRef: 'ADA-OLD', fxRate: 1.26 }]]);
  });
});
