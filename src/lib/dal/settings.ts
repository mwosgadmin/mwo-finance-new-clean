import 'server-only';
import { loadBooks } from '@/lib/db/books';
import { getDb } from '@/lib/db/client';
import {
  addAuthorityLine, bankAccountUsage, createAuthority, createBankAccount, createFund, deleteAuthorityLine, deleteBankAccount, deleteFund, deleteProgram,
  deleteUacs, entriesUsing, exportEverything, findAuthority, fundUsage, isUnused, listAuthorities, listBankAccounts, listFiscalYears, listFunds,
  listLiquidationMonths, listPrograms, listUacs, nextProgramId, nextUacsId, programUsage, saveProgram, saveUacs, setFiscalYearStatus,
  setLiquidationMonthStatus, uacsUsage, updateAuthority, updateAuthorityLine, updateBankAccount, updateFund,
  type AuthorityLineRow, type AuthorityRow, type BankAccountRow, type FiscalYearRow, type FundRow, type ProgramRow, type UacsRow, type Usage,
} from '@/lib/db/settings';
import {
  authorityStatus, BANK_KIND_LABEL, BANK_KINDS, CASH_POOLS, EXTERNAL, FUND_CATEGORIES, FX_ROUNDING_TOLERANCE, isSystemFund, liquidationMonthFor,
  subAccountBalances, toCents, type AuthorityStatus, type BankKind, type SubAccountBalance,
} from '@/lib/engine';
import { postTitle, timeZoneOf } from '@/lib/post';
import { createEntry } from './entries';
import { getPostSettings, postToday } from './post';
import { requireAdmin } from './session';

/** A message the Settings forms can show as it is. */
export class SettingsError extends Error {}

type Raw = Record<string, unknown>;
const str = (raw: Raw, key: string, max = 200) => (typeof raw[key] === 'string' ? (raw[key] as string).trim().slice(0, max) : '');
const fail = (message: string): never => { throw new SettingsError(message); };
const isDate = (v: string) => v === '' || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)));
/** An FX rate from a form: blank means not recorded. */
const rate = (v: string): number | null => {
  const t = v.replace(/,/g, '');
  if (!t) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) fail('Enter the PHP rate as a number above zero, e.g. 55.0000.');
  return n;
};
const money = (v: string, label: string) => {
  if (!/^-?\d[\d,]*(\.\d{1,2})?$/.test(v)) fail(`Enter ${label} as a number, e.g. 12,345.67.`);
  const c = toCents(v);
  if (c < 0) fail(`${label[0].toUpperCase()}${label.slice(1)} cannot be negative.`);
  return c;
};

/** "3 ledger entries, 1 ADAs / ADLs" — what keeps something from being deleted. */
const inUse = (u: Usage) => Object.entries(u).filter(([, n]) => n).map(([what, n]) => `${n} ${what}`).join(', ');

// ---- bank accounts ----

export async function getBankAccounts(): Promise<BankAccountRow[]> {
  await requireAdmin();
  return listBankAccounts(await getDb());
}

const isCashPool = (id: string) => (CASH_POOLS as readonly string[]).includes(id);

/** A bank account's kind from a form: VF (VF Collection Fund) or REGULAR (Regular Fund). */
function parseKind(raw: Raw): BankKind {
  const kind = str(raw, 'kind', 10).toUpperCase();
  if (!(BANK_KINDS as readonly string[]).includes(kind)) fail(`Choose what the account is for: ${BANK_KINDS.map((k) => BANK_KIND_LABEL[k]).join(' or ')}.`);
  return kind as BankKind;
}

/** The post's own bank account (Settings → Accounts). The code is how entries and statement lines name it. */
export async function addBankAccount(raw: Raw): Promise<string> {
  const admin = await requireAdmin();
  const db = await getDb();
  const id = str(raw, 'id', 20).toUpperCase();
  if (!/^[A-Z][A-Z0-9-]{1,19}$/.test(id)) fail('Use a short code in capitals, e.g. VF-BANK or PNB-1615.');
  if (isCashPool(id) || id === EXTERNAL || id.startsWith('COH-')) fail(`${id} is reserved for the books' own use — choose another code.`);
  if ((await listBankAccounts(db)).some((a) => a.id === id)) fail(`${id} already exists.`);
  const name = str(raw, 'name', 120);
  if (!name) fail('Enter the account name.');
  await createBankAccount(db, { id, name, accountNo: str(raw, 'accountNo', 60), currency: 'USD', kind: parseKind(raw) }, admin.email);
  return id;
}

/** Name and number of any account; the kind of a bank account only while nothing names it yet. */
export async function saveBankAccount(raw: Raw): Promise<void> {
  const admin = await requireAdmin();
  const id = str(raw, 'id', 20);
  const db = await getDb();
  const before = (await listBankAccounts(db)).find((a) => a.id === id);
  if (!before) fail('That account no longer exists.');
  const name = str(raw, 'name', 120);
  if (!name) fail('Enter the account name.');
  const accountNo = str(raw, 'accountNo', 60);
  if (isCashPool(id)) {
    await updateBankAccount(db, id, { ...before!, name, accountNo }, admin.email);
    return;
  }
  const kind = parseKind(raw);
  if (kind !== before!.kind && !isUnused(await bankAccountUsage(db, id))) {
    fail(`${id} is already in use, so what it is for cannot change — that would move money between the Regular Fund and the VF Collection Fund.`);
  }
  await updateBankAccount(db, id, { name, accountNo, currency: 'USD', kind }, admin.email);
}

/** Only an account nothing names can go; the cash pools never can. */
export async function removeBankAccount(raw: Raw): Promise<string> {
  const admin = await requireAdmin();
  const id = str(raw, 'id', 20);
  if (isCashPool(id)) fail('Cash on hand is part of every post’s books and cannot be deleted.');
  const db = await getDb();
  if (!(await listBankAccounts(db)).some((a) => a.id === id)) fail('That account no longer exists.');
  const usage = await bankAccountUsage(db, id);
  if (!isUnused(usage)) fail(`${id} cannot be deleted while it is used by ${inUse(usage)}.`);
  await deleteBankAccount(db, id, admin.email);
  return id;
}

// ---- sub-accounts ----

export async function getFunds(): Promise<FundRow[]> {
  await requireAdmin();
  return listFunds(await getDb());
}

async function parseFund(raw: Raw, accounts: BankAccountRow[], system: boolean): Promise<Omit<FundRow, 'id'>> {
  const fund = {
    name: str(raw, 'name', 120),
    category: system ? 'SYSTEM' : str(raw, 'category', 20).toUpperCase(),
    station: str(raw, 'station', 40),
    defaultAuthorityType: system ? '' : str(raw, 'defaultAuthorityType', 3).toUpperCase(),
    homeAccount: str(raw, 'homeAccount', 20),
    active: system || raw.active === 'on' || raw.active === 'true',
  };
  if (!fund.name) fail('Enter the sub-account name.');
  if (!system && (fund.category === 'SYSTEM' || !(FUND_CATEGORIES as readonly string[]).includes(fund.category))) fail('Choose the category: it decides the sub-account’s reports and page.');
  if (!['', 'ADA', 'ADL'].includes(fund.defaultAuthorityType)) fail('The authority type must be ADA or ADL.');
  if (fund.homeAccount && !accounts.some((a) => a.id === fund.homeAccount)) fail('Choose the home account from the list.');
  return fund;
}

export async function addFund(raw: Raw): Promise<string> {
  const admin = await requireAdmin();
  const db = await getDb();
  const id = str(raw, 'id', 20).toUpperCase();
  if (!/^[A-Z][A-Z0-9-]{1,19}$/.test(id)) fail('Use a short code in capitals, e.g. MOOE or LH-REG.');
  if (isSystemFund(id)) fail(`${id} is one of the built-in sub-accounts.`);
  if ((await listFunds(db)).some((f) => f.id === id)) fail(`${id} already exists.`);
  await createFund(db, { id, ...(await parseFund({ ...raw, active: 'on' }, await listBankAccounts(db), false)) }, admin.email);
  return id;
}

export async function saveFund(raw: Raw): Promise<void> {
  const admin = await requireAdmin();
  const db = await getDb();
  const id = str(raw, 'id', 20);
  if (!(await listFunds(db)).some((f) => f.id === id)) fail('That sub-account no longer exists.');
  await updateFund(db, id, await parseFund(raw, await listBankAccounts(db), isSystemFund(id)), admin.email);
}

/** Only a sub-account nothing names can go (retire one that has history with Active unticked); built-in ones never. */
export async function removeFund(raw: Raw): Promise<string> {
  const admin = await requireAdmin();
  const id = str(raw, 'id', 20);
  if (isSystemFund(id)) fail(`${id} is built in: the books rely on it.`);
  const db = await getDb();
  if (!(await listFunds(db)).some((f) => f.id === id)) fail('That sub-account no longer exists.');
  const usage = await fundUsage(db, id);
  if (!isUnused(usage)) fail(`${id} cannot be deleted while it is used by ${inUse(usage)}. Untick Active to retire it instead.`);
  await deleteFund(db, id, admin.email);
  return id;
}

// ---- categories (UACS) and WFP programs ----

export async function getCategories(): Promise<{ uacs: UacsRow[]; programs: ProgramRow[] }> {
  await requireAdmin();
  const db = await getDb();
  const [u, p] = await Promise.all([listUacs(db), listPrograms(db)]);
  return { uacs: u, programs: p };
}

/** A UACS category: add (no id), edit, or delete when no entry uses it. */
export async function changeUacs(raw: Raw): Promise<string> {
  const admin = await requireAdmin();
  const db = await getDb();
  const intent = str(raw, 'intent', 10);
  const id = str(raw, 'id', 20);
  const existing = (await listUacs(db)).find((u) => u.id === id);
  if (intent === 'delete') {
    if (!existing) fail('That category no longer exists.');
    const n = await uacsUsage(db, id);
    if (n) fail(`${existing!.name} is used by ${n} entries — untick Active to retire it instead.`);
    await deleteUacs(db, id, admin.email);
    return `Deleted ${existing!.name}.`;
  }
  if (intent !== 'add' && !existing) fail('That category no longer exists.');
  const row: UacsRow = {
    id: existing?.id ?? (await nextUacsId(db)),
    code: str(raw, 'code', 20).replace(/\s+/g, ''),
    name: str(raw, 'name', 120),
    cdregColumn: existing?.cdregColumn ?? false,
    active: intent === 'add' || raw.active === 'on',
  };
  if (!row.name) fail('Enter the category name, e.g. Telephone Expenses - Mobile.');
  if (row.code && !/^\d{6,12}$/.test(row.code)) fail('Enter the UACS object code as digits, e.g. 5020502001.');
  await saveUacs(db, row, admin.email, intent === 'add');
  return intent === 'add' ? `Added ${row.name}.` : 'Saved.';
}

/** A WFP program: add, edit, or delete when no entry uses it. */
export async function changeProgram(raw: Raw): Promise<string> {
  const admin = await requireAdmin();
  const db = await getDb();
  const intent = str(raw, 'intent', 10);
  const id = str(raw, 'id', 20);
  const existing = (await listPrograms(db)).find((p) => p.id === id);
  if (intent === 'delete') {
    if (!existing) fail('That program no longer exists.');
    const n = await programUsage(db, id);
    if (n) fail(`${existing!.name} is used by ${n} entries — untick Active to retire it instead.`);
    await deleteProgram(db, id, admin.email);
    return `Deleted ${existing!.name}.`;
  }
  if (intent !== 'add' && !existing) fail('That program no longer exists.');
  const row: ProgramRow = { id: existing?.id ?? (await nextProgramId(db)), name: str(raw, 'name', 120), active: intent === 'add' || raw.active === 'on' };
  if (!row.name) fail('Enter the program name.');
  await saveProgram(db, row, admin.email, intent === 'add');
  return intent === 'add' ? `Added ${row.name}.` : 'Saved.';
}

// ---- ADAs and ADLs ----

export interface AuthorityOverview extends AuthorityRow {
  lines: AuthorityLineRow[];
  /** figures for the books year, per sub-account line (empty when nothing is in scope) */
  figures: AuthorityStatus[];
}

export async function getAuthorities(): Promise<{ list: AuthorityOverview[]; funds: FundRow[]; accounts: BankAccountRow[]; booksYear: number }> {
  await requireAdmin();
  const db = await getDb();
  const [{ authorities, lines }, books, funds, accounts] = await Promise.all([listAuthorities(db), loadBooks(db), listFunds(db), listBankAccounts(db)]);
  const statuses = authorityStatus(books);
  return {
    list: authorities.map((a) => ({ ...a, lines: lines.filter((l) => l.ref === a.ref), figures: statuses.filter((s) => s.ref === a.ref) })),
    funds, accounts, booksYear: books.opensCy,
  };
}

export async function getAuthority(ref: string): Promise<(AuthorityOverview & { usedBy: number; funds: FundRow[]; accounts: BankAccountRow[]; booksYear: number }) | null> {
  await requireAdmin();
  const db = await getDb();
  const found = await findAuthority(db, ref);
  if (!found) return null;
  const [books, usedBy, funds, accounts] = await Promise.all([loadBooks(db), entriesUsing(db, ref), listFunds(db), listBankAccounts(db)]);
  return {
    ...found.authority, lines: found.lines, figures: authorityStatus(books).filter((s) => s.ref === ref),
    usedBy, funds, accounts, booksYear: books.opensCy,
  };
}

async function parseAuthority(raw: Raw, accounts: BankAccountRow[], type: string, funds: FundRow[] = []): Promise<Omit<AuthorityRow, 'ref' | 'type'>> {
  const remittedRaw = str(raw, 'remitted', 30);
  const a = {
    docNo: str(raw, 'docNo', 60),
    dateIssued: str(raw, 'dateIssued', 10),
    dateReceived: str(raw, 'dateReceived', 10),
    bankAccount: str(raw, 'bankAccount', 20),
    purpose: str(raw, 'purpose', 200),
    authorized: money(str(raw, 'authorized', 30) || '0', 'the authorized amount'),
    status: str(raw, 'status', 12).toUpperCase() || 'OPEN',
    // what the bank actually credited, and who absorbs the shortfall: ADA only (Labor Attaché, 13 Oct 2026)
    remitted: remittedRaw ? money(remittedRaw, 'the amount actually received') : 0,
    varianceFund: str(raw, 'varianceFund', 20),
    // USD -> PHP at the rate the authority was issued at; the form offers 55 and anyone filling it may change it
    phpFx: rate(str(raw, 'phpFx', 20)),
  };
  if (a.remitted && type !== 'ADA') fail('Only an ADA is remitted — an ADL is a claim on money already in the VF pool.');
  if (a.remitted > a.authorized) fail('The amount received cannot be more than the amount ordered.');
  if (a.varianceFund && funds.length && !funds.some((f) => f.id === a.varianceFund)) fail('Choose the sub-account that absorbs the difference.');
  if (a.remitted && a.remitted < a.authorized && !a.varianceFund) fail('Choose where the difference is charged.');
  if (!isDate(a.dateIssued)) fail('Enter the date issued as a date.');
  if (!isDate(a.dateReceived)) fail('Enter the date received as a date.');
  const bank = accounts.find((x) => x.id === a.bankAccount);
  if (a.bankAccount && !bank) fail('Choose the bank account from the list.');
  if (!['OPEN', 'CLOSED', 'SUPERSEDED'].includes(a.status)) fail('Status must be Open, Closed or Superseded.');
  // an ADA is remitted into the Regular Fund, an ADL is a claim on the VF Collection Fund (rulebook §2)
  if (bank && type === 'ADA' && bank.kind !== 'REGULAR') fail('An ADA is remitted into a Regular Fund account — choose one.');
  if (bank && type === 'ADL' && bank.kind !== 'VF') fail('An ADL is drawn on a VF Collection Fund account — choose one.');
  return a;
}

async function parseLine(raw: Raw, funds: FundRow[]): Promise<Omit<AuthorityLineRow, 'id' | 'ref'>> {
  const fund = str(raw, 'fund', 20);
  if (!funds.some((f) => f.id === fund)) fail('Choose the sub-account for this line.');
  const cy = Number(str(raw, 'appliesCy', 4));
  if (!Number.isInteger(cy) || cy < 2000 || cy > 2100) fail('Enter the year the line applies to, e.g. 2026.');
  return { fund, amount: money(str(raw, 'amount', 30), 'the line amount'), appliesCy: cy };
}

/** Changes to an authority's amounts move balances and reports, so a reason is kept with each. */
const reasonOf = (raw: Raw) => str(raw, 'reason', 300) || fail('Say why — it is kept in the history.');

export async function addAuthority(raw: Raw): Promise<{ ref: string; posted: string[] }> {
  const admin = await requireAdmin();
  const db = await getDb();
  const ref = str(raw, 'ref', 40).toUpperCase().replace(/\s+/g, '');
  const type = ref.startsWith('ADA-') ? 'ADA' : ref.startsWith('ADL-') ? 'ADL' : fail('The reference starts with ADA- or ADL-, e.g. ADA-1234 or ADL-2026-09-101.');
  if (!/^AD[AL]-[A-Z0-9-]{1,36}$/.test(ref)) fail('Use letters, numbers and dashes only in the reference.');
  if (await findAuthority(db, ref)) fail(`${ref} already exists.`);
  const [accounts, funds] = await Promise.all([listBankAccounts(db), listFunds(db)]);
  const a = await parseAuthority(raw, accounts, type, funds);
  const withLine = str(raw, 'fund', 20) !== '';
  const line = withLine ? await parseLine(raw, funds) : null;
  if (line && line.amount > a.authorized) fail('The line cannot be more than the authorized amount.');
  if (a.remitted && !a.dateReceived) fail('Enter the date received — the remittance is dated by it.');
  if (a.remitted && !line) fail('Add the first line: the remittance goes into the Regular Fund under that sub-account.');
  const into = a.bankAccount || accounts.find((x) => x.kind === 'REGULAR')?.id;
  if (a.remitted && !into) fail('Add a Regular Fund bank account first (Settings → Accounts): the remittance goes into it.');
  await createAuthority(db, { ref, type, ...a }, line, admin.email);
  const posted = a.remitted ? await postRemittance(ref, a, line!.fund, into!) : [];
  return { ref, posted };
}

/**
 * The Ledger side of a new ADA (Labor Attaché, 13 Oct 2026): the remittance at the amount ordered, and — when the
 * bank credited less because the remitting or receiving bank took its cut at source — the shortfall as a
 * REMITTANCE_VARIANCE against the sub-account that absorbs it. The two together leave the Regular Fund holding exactly
 * what the bank credited, so the statement ties without anyone having to remember the variance.
 */
async function postRemittance(ref: string, a: Omit<AuthorityRow, 'ref' | 'type'>, fund: string, account: string): Promise<string[]> {
  const shortfall = a.authorized - a.remitted;
  const posted: string[] = [];
  const common = { date: a.dateReceived, currency: 'USD', fxRate: '', intent: 'post' };
  const remittance = await createEntry({
    ...common, type: 'REMITTANCE', authorityRef: ref,
    fromFund: '', fromAccount: 'EXTERNAL', toFund: fund, toAccount: account,
    amount: (a.authorized / 100).toFixed(2),
    particulars: `${ref} declared amount.`,
  }, 'post');
  posted.push(remittance.id);
  if (shortfall > 0) {
    const variance = await createEntry({
      ...common, type: 'REMITTANCE_VARIANCE', authorityRef: '',
      fromFund: a.varianceFund, fromAccount: account, toFund: '', toAccount: 'EXTERNAL',
      amount: (shortfall / 100).toFixed(2),
      particulars: `Netted at source by the remitting or receiving bank on ${ref}: ordered ${(a.authorized / 100).toFixed(2)}, received ${(a.remitted / 100).toFixed(2)}.`,
    }, 'post');
    posted.push(variance.id);
  }
  return posted;
}

export async function saveAuthority(raw: Raw): Promise<void> {
  const admin = await requireAdmin();
  const db = await getDb();
  const ref = str(raw, 'ref', 40);
  const found = await findAuthority(db, ref);
  if (!found) fail('That authority no longer exists.');
  const a = await parseAuthority(raw, await listBankAccounts(db), found!.authority.type, await listFunds(db));
  const onLines = found!.lines.reduce((s, l) => s + l.amount, 0);
  if (a.authorized < onLines) fail(`The authorized amount cannot be less than its lines (${(onLines / 100).toFixed(2)}).`);
  // a field the form did not send is one it does not show: keep what is on record rather than blanking it
  const kept = {
    remitted: 'remitted' in raw ? a.remitted : found!.authority.remitted,
    varianceFund: 'varianceFund' in raw ? a.varianceFund : found!.authority.varianceFund,
    phpFx: 'phpFx' in raw ? a.phpFx : found!.authority.phpFx,
  };
  await updateAuthority(db, ref, { type: found!.authority.type, ...a, ...kept }, admin.email, reasonOf(raw));
}

export async function addLine(raw: Raw): Promise<void> {
  const admin = await requireAdmin();
  const db = await getDb();
  const ref = str(raw, 'ref', 40);
  const found = await findAuthority(db, ref);
  if (!found) fail('That authority no longer exists.');
  const line = await parseLine(raw, await listFunds(db));
  const onLines = found!.lines.reduce((s, l) => s + l.amount, 0) + line.amount;
  if (onLines > found!.authority.authorized) fail(`The lines would add up to more than the authorized ${(found!.authority.authorized / 100).toFixed(2)}.`);
  await addAuthorityLine(db, ref, line, admin.email, reasonOf(raw));
}

export async function saveLine(raw: Raw): Promise<void> {
  const admin = await requireAdmin();
  const db = await getDb();
  const id = str(raw, 'lineId', 20);
  const ref = str(raw, 'ref', 40);
  const found = await findAuthority(db, ref);
  const current = found?.lines.find((l) => l.id === id);
  if (!found || !current) fail('That line no longer exists.');
  const line = await parseLine(raw, await listFunds(db));
  const onLines = found!.lines.reduce((s, l) => s + (l.id === id ? line.amount : l.amount), 0);
  if (onLines > found!.authority.authorized) fail(`The lines would add up to more than the authorized ${(found!.authority.authorized / 100).toFixed(2)}.`);
  await updateAuthorityLine(db, id, line, admin.email, reasonOf(raw));
}

export async function removeLine(raw: Raw): Promise<void> {
  const admin = await requireAdmin();
  const db = await getDb();
  const id = str(raw, 'lineId', 20);
  const ref = str(raw, 'ref', 40);
  const found = await findAuthority(db, ref);
  if (!found?.lines.some((l) => l.id === id)) fail('That line no longer exists.');
  await deleteAuthorityLine(db, id, admin.email, reasonOf(raw));
}

// ---- books years ----

export interface YearOverview {
  booksYear: number;
  years: (FiscalYearRow & { entries: number })[];
  /** what would carry into next year, as the books stand today */
  carry: { balances: SubAccountBalance[]; authorities: { ref: string; fund: string; unwithdrawn: number; cash: number; carry: number }[] };
}

export async function getYears(): Promise<YearOverview> {
  await requireAdmin();
  const db = await getDb();
  const [rows, books] = await Promise.all([listFiscalYears(db), loadBooks(db)]);
  const counts = new Map<number, number>();
  for (const e of books.entries) counts.set(Number(e.date.slice(0, 4)), (counts.get(Number(e.date.slice(0, 4))) ?? 0) + 1);
  const years = [...new Set([...counts.keys(), ...rows.map((r) => r.year), books.opensCy])].sort((a, b) => b - a).map((year) => {
    const row = rows.find((r) => r.year === year);
    return { year, status: row?.status ?? 'OPEN', closedAt: row?.closedAt ?? null, closedBy: row?.closedBy ?? '', entries: counts.get(year) ?? 0 } as const;
  });
  const balances = subAccountBalances(books, `${books.opensCy}-12-31`).filter((s) => s.inVf || s.inRegular || s.cash);
  // an authority's unwithdrawn money and the cash drawn under it both carry: next year's line is the two together (§4)
  const authorities = authorityStatus(books)
    .map((s) => ({ ref: s.ref, fund: s.fund, unwithdrawn: Math.max(0, s.unwithdrawn), cash: s.cashOnHand, carry: Math.max(0, s.unwithdrawn) + s.cashOnHand }))
    // a few cents left from converting local currency one line at a time is rounding, not money to carry (checks C6)
    .filter((s) => s.carry > FX_ROUNDING_TOLERANCE);
  return { booksYear: books.opensCy, years: [...years], carry: { balances, authorities } };
}

export async function closeYear(raw: Raw): Promise<number> {
  const admin = await requireAdmin();
  const year = Number(str(raw, 'year', 4));
  if (str(raw, 'confirmYear', 4) !== String(year)) fail(`Type ${year} to confirm.`);
  if (raw.backupSaved !== 'on') fail('Download a backup first, then tick the box.');
  const db = await getDb();
  if ((await listFiscalYears(db)).some((y) => y.year === year && y.status === 'CLOSED')) fail(`${year} is already closed.`);
  await setFiscalYearStatus(db, year, 'CLOSED', admin.email, str(raw, 'reason', 300));
  return year;
}

export async function reopenYear(raw: Raw): Promise<number> {
  const admin = await requireAdmin();
  const year = Number(str(raw, 'year', 4));
  if (str(raw, 'confirmYear', 4) !== String(year)) fail(`Type ${year} to confirm.`);
  await setFiscalYearStatus(await getDb(), year, 'OPEN', admin.email, reasonOf(raw));
  return year;
}

// ---- locked liquidation months ----

export interface MonthsOverview {
  months: { month: string; status: 'LOCKED' | 'OPEN'; lockedAt: Date | null; lockedBy: string; reason: string; entries: number }[];
  /** the month a new transaction dated today would be reported in */
  nextOpen: string;
}

/** Every liquidation month the books use, newest first, with how many entries are reported in it. */
export async function getLiquidationMonths(): Promise<MonthsOverview> {
  await requireAdmin();
  const db = await getDb();
  const [rows, books] = await Promise.all([listLiquidationMonths(db), loadBooks(db)]);
  const counts = new Map<string, number>();
  for (const e of books.entries) if (e.status !== 'VOID') counts.set(e.month, (counts.get(e.month) ?? 0) + 1);
  const months = [...new Set([...counts.keys(), ...rows.map((r) => r.month)])]
    .sort((a, b) => b.localeCompare(a))
    .map((month) => {
      const row = rows.find((r) => r.month === month);
      return {
        month, status: row?.status ?? ('OPEN' as const), lockedAt: row?.lockedAt ?? null,
        lockedBy: row?.lockedBy ?? '', reason: row?.reason ?? '', entries: counts.get(month) ?? 0,
      };
    });
  return { months, nextOpen: liquidationMonthFor(await postToday(), books.lockedMonths) };
}

export async function setMonthLock(raw: Raw): Promise<{ month: string; locked: boolean }> {
  const admin = await requireAdmin();
  const month = str(raw, 'month', 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) fail('Choose the liquidation month.');
  const lock = str(raw, 'intent', 10) !== 'unlock';
  const db = await getDb();
  const rows = await listLiquidationMonths(db);
  const now = rows.find((r) => r.month === month)?.status ?? 'OPEN';
  if (lock && now === 'LOCKED') fail(`${month} is already locked.`);
  if (!lock && now !== 'LOCKED') fail(`${month} is not locked.`);
  await setLiquidationMonthStatus(db, month, lock ? 'LOCKED' : 'OPEN', admin.email, str(raw, 'reason', 300));
  return { month, locked: lock };
}

// ---- backup ----

export async function getBackup(): Promise<{ filename: string; body: string }> {
  const admin = await requireAdmin();
  const data = await exportEverything(await getDb());
  const post = await getPostSettings();
  const stamp = new Intl.DateTimeFormat('sv-SE', { timeZone: timeZoneOf(post), dateStyle: 'short', timeStyle: 'short' }).format(new Date()).replace(/[: ]/g, '-');
  const slug = postTitle(post).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mwo';
  const counts = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length]));
  return {
    filename: `${slug}-finance-backup-${stamp}.json`,
    body: JSON.stringify({ app: 'mwo-finance', post: postTitle(post), format: 1, exportedAt: new Date().toISOString(), exportedBy: admin.email, counts, data }, null, 1),
  };
}
