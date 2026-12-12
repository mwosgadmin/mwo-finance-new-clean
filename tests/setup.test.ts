/**
 * A new post starts from the migrations alone: its own bank accounts and sub-accounts to set up, and no ADAs, ADLs,
 * transactions or statement lines. Runs on an in-memory Postgres (PGlite).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadBooks, readPostSettings } from '../src/lib/db/books';
import { bootstrapAdmin, findActiveUser, updateUser } from '../src/lib/db/users';
import type { Db } from '../src/lib/db/client';
import * as schema from '../src/lib/db/schema';
import { bankAccounts, buildOverview, runChecks, trackerFunds, type Books } from '../src/lib/engine';

let db: Db;
let books: Books;

beforeAll(async () => {
  const pg = new PGlite();
  for (const f of readdirSync('drizzle').filter((x) => x.endsWith('.sql')).sort()) {
    await pg.exec(readFileSync(`drizzle/${f}`, 'utf8').replaceAll('--> statement-breakpoint', ''));
  }
  db = drizzle(pg, { schema }) as unknown as Db;
  books = await loadBooks(db);
});

describe('a new post', () => {
  it('has no authorities, transactions or statement lines', () => {
    expect(books.authorities).toEqual([]);
    expect(books.lines).toEqual([]);
    expect(books.entries).toEqual([]);
    expect(books.statements).toEqual([]);
  });

  it('starts with two bank accounts, VF and MOOE, and cash on hand in local currency and USD', () => {
    expect(bankAccounts(books)).toEqual(['VF-BANK', 'MOOE-BANK']);
    expect(bankAccounts(books, 'VF')).toEqual(['VF-BANK']);
    expect(bankAccounts(books, 'REGULAR')).toEqual(['MOOE-BANK']);
    expect(books.accounts.filter((a) => a.kind === 'CASH').map((a) => a.id)).toEqual(['COH-LOCAL', 'COH-USD']);
  });

  it('starts with MOOE, AF, MWRC, LH-ATN and LH-REG, each with its own page', () => {
    expect(trackerFunds(books).map((t) => t.fund)).toEqual(['MOOE', 'AF', 'MWRC', 'LH-ATN', 'LH-REG']);
    expect(books.funds.filter((f) => f.category === 'SYSTEM').map((f) => f.id)).toEqual(['VF-POOL', 'MAINT', 'INT-ADJ']);
  });

  it('has the UACS columns of the MOOE CDReg and the AKSYON Fund columns to code expenses to', () => {
    expect(books.uacs.filter((u) => u.cdregColumn && /^UACS-/.test(u.id))).toHaveLength(10);
    expect(books.uacs.filter((u) => /^AF-\d\d$/.test(u.id))).toHaveLength(8);
  });

  it('asks for the post name, currency and time zone: nothing is set yet', async () => {
    expect(await readPostSettings(db)).toEqual({ postName: '', localCurrency: '', timeZone: '', booksOpenYear: null });
    expect(books.localCurrency).toBe('');
  });

  it('shows an empty overview and passes every check', () => {
    const o = buildOverview(books);
    expect(o.accounts).toMatchObject({ regularFund: 0, vfCollectionFund: 0, cashOnHand: 0 });
    expect(o.groups.flatMap((g) => g.cards)).toEqual([]);
    expect(runChecks(books).filter((c) => c.status === 'FAIL')).toEqual([]);
  });
});

describe('the first Admin', () => {
  it('is the AUTH_BOOTSTRAP_ADMIN email, added on first sign-in while there is no Admin, and only then', async () => {
    expect(await bootstrapAdmin(db, 'someone@example.org', 'first.admin@example.org')).toBeNull();
    expect(await bootstrapAdmin(db, 'First.Admin@example.org', undefined)).toBeNull();
    expect(await bootstrapAdmin(db, 'First.Admin@example.org', 'first.admin@example.org', 'First Admin')).toMatchObject({ email: 'first.admin@example.org', role: 'ADMIN' });
    // with no active Admin left it works again (a way back in for whoever controls the deployment's settings)…
    await updateUser(db, 'first.admin@example.org', { active: false });
    expect(await bootstrapAdmin(db, 'other@example.org', 'other@example.org')).toMatchObject({ role: 'ADMIN' });
    // …and once there is an Admin it does nothing, even for an email that was an Admin before
    expect(await bootstrapAdmin(db, 'first.admin@example.org', 'first.admin@example.org')).toBeNull();
    expect(await findActiveUser(db, 'first.admin@example.org')).toBeNull();
  });
});
