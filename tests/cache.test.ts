/**
 * The books held in memory between page loads must never be stale: any change to any table they are read from has
 * to move the fingerprint, however the change was made. Runs on an in-memory Postgres (PGlite), no office data.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { booksStamp, loadBooksCached } from '../src/lib/db/books';
import type { Db } from '../src/lib/db/client';
import * as schema from '../src/lib/db/schema';
import { buildOverview } from '../src/lib/engine';

let pg: PGlite;
let db: Db;
const entry = (id: string, over = '') => `insert into ledger_entries (id, date, month, type, status, from_fund, from_account, to_account, currency, amount_cents, usd_cents${over ? ', fx_rate, local_cents, to_fund' : ''})
  values ('${id}', '2026-11-05', '2026-11', 'EXPENSE', 'POSTED', 'MOOE', 'COH-USD', 'EXTERNAL', 'USD', 1000, 1000${over})`;

beforeAll(async () => {
  pg = new PGlite();
  for (const f of readdirSync('drizzle').filter((x) => x.endsWith('.sql')).sort()) {
    await pg.exec(readFileSync(`drizzle/${f}`, 'utf8').replaceAll('--> statement-breakpoint', ''));
  }
  db = drizzle(pg, { schema }) as unknown as Db;
  // the migrations create the new-post defaults: MOOE, AF, MWRC, LH-ATN, LH-REG, and the VF-BANK and MOOE-BANK accounts
  await pg.exec(entry('E1'));
});

describe('the books kept in memory', () => {
  it('are the same copy while nothing changes', async () => {
    const a = await loadBooksCached(db);
    const b = await loadBooksCached(db);
    expect(b).toBe(a);
    expect(a.entries.map((e) => e.id)).toEqual(['E1']);
  });

  it('cannot be changed in place by the code that reads them', async () => {
    const books = await loadBooksCached(db);
    expect(() => (books.entries as unknown[]).push({})).toThrow();
    expect(() => (books.funds as unknown[]).reverse()).toThrow();
  });

  it.each([
    ['an entry added', entry('E2')],
    ['an entry edited, even back to a value it had', `update ledger_entries set payee = 'x' where id = 'E1'`],
    ['an entry deleted', `delete from ledger_entries where id = 'E2'`],
    ['one deleted and another added, so the count is the same', `delete from ledger_entries where id = 'E1'; ${entry('E3')}`],
    ['an authority added', `insert into authorities (ref, type) values ('ADA-1', 'ADA')`],
    ['an authority line', `insert into authority_lines (id, ref, fund, amount_cents, applies_cy) values ('L1', 'ADA-1', 'AF', 100, 2026)`],
    ['a sub-account renamed', `update funds set name = 'MOOE Office' where id = 'MOOE'`],
    ['a category', `insert into uacs (id, name) values ('UACS-1', 'Rent')`],
    ['a WFP program', `insert into programs (id, name) values ('PROG-GA', 'General Administration')`],
    ['a bank account', `insert into bank_accounts (id, name, kind) values ('PNB-0001', 'Second Regular Fund account', 'REGULAR')`],
    ['a statement line', `insert into statement_lines (id, account, date) values ('S1', 'MOOE-BANK', '2026-11-05')`],
    ['a locked month', `insert into liquidation_months (month, status) values ('2026-10', 'LOCKED')`],
    ['the local currency set', `insert into app_settings (key, value) values ('localCurrency', 'MYR')`],
  ])('reload after %s, even by plain SQL', async (_what, statement) => {
    const before = await loadBooksCached(db);
    const stamp = await booksStamp(db);
    await pg.exec(statement);
    expect(await booksStamp(db)).not.toBe(stamp);
    const after = await loadBooksCached(db);
    expect(after).not.toBe(before);
    expect(await loadBooksCached(db)).toBe(after);
  });

  it('show the change', async () => {
    const books = await loadBooksCached(db);
    expect(books.entries.map((e) => e.id)).toEqual(['E3']);
    expect(books.funds.find((f) => f.id === 'MOOE')?.name).toBe('MOOE Office');
    expect(books.lockedMonths).toEqual(['2026-10']);
    expect(books.localCurrency).toBe('MYR');
  });
});

describe('Overview: spending by sub-account and who holds the cash', () => {
  it('charts the MOOE and AKSYON Fund sub-accounts on their own, and lists only sub-accounts with cash', async () => {
    await pg.exec(`
      insert into ledger_entries (id, date, month, type, status, from_fund, from_account, to_fund, to_account, charge_fund, currency, amount_cents, fx_rate, usd_cents, local_cents) values
      ('W1', '2026-09-01', '2026-09', 'WITHDRAWAL', 'POSTED', 'AF', 'MOOE-BANK', 'AF', 'COH-LOCAL', '', 'LOCAL', 127000, 1.27, 100000, 127000),
      ('W2', '2026-09-01', '2026-09', 'WITHDRAWAL', 'POSTED', 'AF', 'MOOE-BANK', 'AF', 'COH-USD', '', 'USD', 50000, null, 50000, null),
      ('P1', '2026-09-10', '2026-09', 'EXPENSE', 'POSTED', 'AF', 'COH-LOCAL', '', 'EXTERNAL', '', 'LOCAL', 25400, 1.27, 20000, 25400),
      ('P2', '2026-11-12', '2026-11', 'EXPENSE', 'POSTED', 'VF-POOL', 'VF-BANK', '', 'EXTERNAL', 'MOOE', 'USD', 7000, null, 7000, null),
      ('P3', '2026-11-12', '2026-11', 'EXPENSE', 'POSTED', 'LH-REG', 'VF-BANK', '', 'EXTERNAL', '', 'USD', 9900, null, 9900, null),
      ('P4', '2026-11-13', '2026-11', 'EXPENSE', 'DRAFT', 'AF', 'COH-LOCAL', '', 'EXTERNAL', '', 'LOCAL', 12700, 1.27, 10000, 12700);`);
    const o = buildOverview(await loadBooksCached(db));
    expect(o.trends.spending.months).toEqual(['2026-09', '2026-10', '2026-11']);
    // E3 is MOOE's own USD 10.00 in November; P2 is charged to it from the VF pool; LH-REG and the draft are left out
    expect(o.trends.spending.funds.map((f) => [f.fund, f.values])).toEqual([['MOOE', [0, 0, 8000]], ['AF', [20000, 0, 0]]]);
    expect(o.accounts.cashBySubAccount).toEqual([
      { fund: 'AF', name: 'AKSYON Fund', local: 101600, localUsd: 80000, usd: 50000 },
      { fund: 'MOOE', name: 'MOOE Office', local: 0, localUsd: 0, usd: -1000 },
    ]);
    expect(o.currency).toBe('MYR');
    // the money left the VF Collection Fund and the Regular Fund by account kind, not by a fixed account id
    expect(o.accounts.vfCollectionFund).toBe(-16900);
    expect(o.accounts.regularFund).toBe(-150000);
    const held = o.accounts.cashBySubAccount.reduce((a, h) => a + h.localUsd + h.usd, 0);
    expect(held).toBe(o.accounts.cashOnHand);
  });
});
