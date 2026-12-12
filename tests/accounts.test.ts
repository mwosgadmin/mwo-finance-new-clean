/** The post's own bank accounts and sub-accounts drive the books: nothing is tied to one office's account ids. */
import { describe, expect, it } from 'vitest';
import {
  bankKind, checkVfAuthority, entryAccounts, isBank, isCash, reportKind, reportTypesFor, restampFrom, subAccountBalances, trackerConfig, validateEntry,
  type Books, type EntryInput, type LedgerEntry,
} from '../src/lib/engine';

const books: Books = {
  entries: [], statements: [], authorities: [], lines: [], uacs: [{ id: 'UACS-001', code: '5020101000', name: 'Travel', cdregColumn: true, active: true }],
  controlTotals: [], liquidations: [], programs: [], lockedMonths: [], opensCy: 2027, localCurrency: 'MYR',
  accounts: [
    { id: 'MBB-VF', name: 'VF Collection Fund', accountNo: '5140-1234', currency: 'USD', kind: 'VF' },
    { id: 'LBP-REG', name: 'MOOE', accountNo: '0000-1', currency: 'USD', kind: 'REGULAR' },
    { id: 'LBP-REG2', name: 'Second Regular', accountNo: '0000-2', currency: 'USD', kind: 'REGULAR' },
    { id: 'COH-LOCAL', name: 'Cash on hand — local currency', accountNo: '', currency: '', kind: 'CASH' },
    { id: 'COH-USD', name: 'Cash on hand — USD', accountNo: '', currency: 'USD', kind: 'CASH' },
  ],
  funds: [
    { id: 'VF-POOL', name: 'VF Collections', category: 'SYSTEM', authorityType: '', homeAccount: 'MBB-VF', active: true },
    { id: 'MOOE', name: 'MOOE', category: 'MOOE', authorityType: 'ADL', homeAccount: 'MBB-VF', active: true },
    { id: 'AF', name: 'AKSYON Fund', category: 'AF', authorityType: 'ADA', homeAccount: 'LBP-REG2', active: true },
    { id: 'SHELTER', name: 'Shelter rent', category: 'OTHER', authorityType: 'ADL', homeAccount: '', active: true },
  ],
};

const input = (over: Partial<EntryInput>): EntryInput => ({
  date: '2027-01-05', month: '2027-01', type: 'EXPENSE', authorityRef: '', fromFund: '', fromAccount: '', toFund: '', toAccount: '', chargeFund: '',
  currency: 'USD', amount: 10000, fxRate: null, orNo: '', payee: '', particulars: '', ofwBeneficiary: '', uacsId: '', programId: '', docRef: '',
  stmtLineId: '', notes: '', ...over,
});

describe('accounts', () => {
  it('any account that is not cash or outside is a bank account, and its kind comes from Settings', () => {
    expect(isCash('COH-LOCAL') && isCash('COH-USD')).toBe(true);
    expect(isBank('MBB-VF') && isBank('LBP-REG2')).toBe(true);
    expect(isBank('EXTERNAL') || isBank('COH-USD') || isBank('')).toBe(false);
    expect(bankKind(books, 'MBB-VF')).toBe('VF');
    expect(bankKind(books, 'LBP-REG2')).toBe('REGULAR');
    expect(entryAccounts(books)).toEqual(['MBB-VF', 'LBP-REG', 'LBP-REG2', 'COH-LOCAL', 'COH-USD', 'EXTERNAL']);
  });

  it('a collection goes into a VF Collection Fund account and a remittance into a Regular Fund account', () => {
    const ok = validateEntry(input({ type: 'COLLECTION', fromAccount: 'EXTERNAL', toFund: 'VF-POOL', toAccount: 'MBB-VF' }), books);
    expect(ok.errors).toEqual({});
    const wrong = validateEntry(input({ type: 'COLLECTION', fromAccount: 'EXTERNAL', toFund: 'VF-POOL', toAccount: 'LBP-REG' }), books);
    expect(wrong.errors.toAccount).toBe('This type moves money to the VF Collection Fund.');
    expect(validateEntry(input({ type: 'REMITTANCE', fromAccount: 'EXTERNAL', toFund: 'AF', toAccount: 'LBP-REG2' }), books).errors).toEqual({});
    expect(validateEntry(input({ type: 'REMITTANCE', fromAccount: 'EXTERNAL', toFund: 'AF', toAccount: 'PNB-1615' }), books).errors.toAccount).toBe('Choose the account.');
  });

  it('a local-currency payment is converted at its rate', () => {
    const v = validateEntry(input({ fromFund: 'MOOE', fromAccount: 'COH-LOCAL', toAccount: 'EXTERNAL', currency: 'LOCAL', amount: 45000, fxRate: 4.5, uacsId: 'UACS-001' }), books);
    expect(v.errors).toEqual({});
    expect([v.usd, v.local]).toEqual([10000, 45000]);
  });

  it('balances add up by kind across every account of that kind', () => {
    const e = (id: string, to: string, usd: number): LedgerEntry => ({
      ...input({ type: 'REMITTANCE', fromAccount: 'EXTERNAL', toFund: 'AF', toAccount: to }), id, status: 'POSTED', usd, local: null, amount: usd,
    });
    const s = subAccountBalances({ ...books, entries: [e('R1', 'LBP-REG', 500), e('R2', 'LBP-REG2', 700), e('R3', 'MBB-VF', 11)] }).find((x) => x.fund === 'AF')!;
    expect([s.inRegular, s.inVf, s.total]).toEqual([1200, 11, 1211]);
  });

  it('every debit of a VF Collection Fund account needs its authority (C19), whatever the account is called', () => {
    const debit = { ...input({ type: 'BANK_CHARGE', fromFund: 'VF-POOL', fromAccount: 'MBB-VF', toAccount: 'EXTERNAL' }), id: 'C1', status: 'POSTED' as const, usd: 100, local: null };
    expect(checkVfAuthority({ ...books, entries: [debit] }).items.map((i) => i.label)).toEqual(['C1']);
  });
});

describe('sub-accounts', () => {
  it('report on the templates of their category', () => {
    expect([reportKind(books, 'MOOE'), reportKind(books, 'AF'), reportKind(books, 'SHELTER')]).toEqual(['MOOE', 'AF', 'OTHER']);
    expect(reportTypesFor(books, 'SHELTER')).toEqual(['CDREC', 'SUMMARY']);
  });

  it('withdraw under their usual authority: an ADL from VF-POOL, an ADA from their own money in the Regular Fund', () => {
    expect(trackerConfig(books, 'MOOE')).toMatchObject({ kind: 'MOOE', authorityType: 'ADL', path: '/sub-accounts/MOOE', withdrawFrom: { fund: 'VF-POOL', account: 'MBB-VF' } });
    // the home account, when it is a bank of the right kind
    expect(trackerConfig(books, 'AF')).toMatchObject({ kind: 'AF', authorityType: 'ADA', withdrawFrom: { fund: 'AF', account: 'LBP-REG2' } });
    // no home account: the post's first bank of that kind
    expect(trackerConfig(books, 'SHELTER')?.withdrawFrom).toEqual({ fund: 'VF-POOL', account: 'MBB-VF' });
    expect(trackerConfig(books, 'VF-POOL')).toBeNull();
  });

  it('are re-stamped only from the first month of the books, or after the last locked month', () => {
    expect(restampFrom(books)).toBe('2027-01');
    expect(restampFrom({ ...books, lockedMonths: ['2027-02', '2027-03'] })).toBe('2027-04');
  });
});
