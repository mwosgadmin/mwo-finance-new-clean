/** Ordering the entry lists by a column. Synthetic rows only. */
import { describe, expect, it } from 'vitest';
import { LEDGER_SORTS, sortEntries, sortTrackerRows, TRACKER_SORTS, type Books, type TrackerRow } from '../src/lib/engine';

type Entry = Books['entries'][number];
const entry = (id: string, date: string, payee: string, authorityRef: string, usd: number): Entry => ({
  id, date, month: date.slice(0, 7), type: 'EXPENSE', status: 'POSTED', authorityRef, fromFund: 'MWRC', fromAccount: 'COH-LOCAL', toFund: '',
  toAccount: 'EXTERNAL', chargeFund: '', currency: 'LOCAL', amount: usd, fxRate: 1, usd, local: usd, orNo: '', payee, particulars: '', ofwBeneficiary: '',
  uacsId: '', programId: '', docRef: '', stmtLineId: '', notes: '',
});
// newest first, as filterEntries hands them over
const rows = [
  entry('E5', '2026-11-20', 'Zeta', 'ADL-B', 300),
  entry('E4', '2026-11-06', 'alpha', '', 900),
  entry('E3', '2026-11-04', '', 'ADL-A', 100),
  entry('E2', '2026-08-06', 'Alpha', 'ADL-A', 900),
  entry('E1', '2026-08-05', 'Mid', 'ADL-B', 500),
];
const ids = (xs: readonly Entry[]) => xs.map((e) => e.id).join(' ');

describe('Ledgers list order', () => {
  it('is newest first unless a column is chosen, and turns around', () => {
    expect(ids(sortEntries(rows))).toBe('E5 E4 E3 E2 E1');
    expect(ids(sortEntries(rows, 'date', false))).toBe('E1 E2 E3 E4 E5');
  });
  it('by payee: A to Z ignoring case, newest first within a payee, blanks last either way', () => {
    expect(ids(sortEntries(rows, 'payee'))).toBe('E4 E2 E1 E5 E3');
    expect(ids(sortEntries(rows, 'payee', true))).toBe('E5 E1 E4 E2 E3');
  });
  it('by amount: largest first, ties newest first', () => {
    expect(ids(sortEntries(rows, 'amount'))).toBe('E4 E2 E1 E5 E3');
    expect(ids(sortEntries(rows, 'amount', false))).toBe('E3 E5 E1 E4 E2');
  });
  it('by ADA / ADL: grouped, newest first inside each, rows with none last', () => {
    expect(ids(sortEntries(rows, 'authority'))).toBe('E3 E2 E5 E1 E4');
  });
  it('never loses or repeats a row', () => {
    for (const s of LEDGER_SORTS) for (const d of [true, false]) expect(sortEntries(rows, s, d).map((e) => e.id).sort().join(' ')).toBe('E1 E2 E3 E4 E5');
  });
});

describe('tracker list order', () => {
  const t: TrackerRow[] = rows.map((e) => ({ entry: e, debit: null, credit: { amount: e.usd, currency: 'LOCAL' }, category: '', uacsCode: '', group: '', subgroup: '' }));
  const tids = (xs: TrackerRow[]) => xs.map((r) => r.entry.id).join(' ');
  it('offers the authority column', () => {
    expect(TRACKER_SORTS).toContain('authority');
    expect(tids(sortTrackerRows(t, 'authority'))).toBe('E3 E2 E5 E1 E4');
  });
  it('keeps the newest first inside one payee', () => {
    expect(tids(sortTrackerRows(t, 'payee'))).toBe('E4 E2 E1 E5 E3');
  });
});
