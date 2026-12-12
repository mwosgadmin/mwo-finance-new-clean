import 'server-only';
import { z } from 'zod';
import { loadBooks } from '@/lib/db/books';
import { getDb, type Db } from '@/lib/db/client';
import {
  entryIdsForMonth, findEntry, findStatement, insertEntry, insertStatement, isYearClosed, listAudit, saveEntryEdit,
  saveStatementEdit, setEntryStatus, statementIdsFor, type AuditEntry, type EntryMeta,
} from '@/lib/db/entries';
import {
  bankAccounts, filterEntries, LEDGER_FILTER_KEYS, liquidationMonthFor, nextEntryId, nextStatementId, toCents, validateEntry, type EntryInput, type EntryValidation,
  type LedgerEntry, type LedgerFilter, type StatementLine,
} from '@/lib/engine';
import { type CurrentUser, requireAdmin, requireEditor, requireNonAuditor } from './session';

/**
 * Entry workflow (Labor Attaché, 14 Sep 2026): Staff enter drafts; an Admin approves them into the books, or posts
 * directly. Admins may edit or void any entry — a posted one only with a reason, and every change is kept in the
 * audit log. A closed year cannot be changed.
 */
export class EntryError extends Error {
  constructor(message: string, readonly fieldErrors: Record<string, string> = {}) {
    super(message);
  }
}

type Raw = Record<string, unknown>;
const CHECK = 'Check the highlighted fields.';

function str(raw: Raw, key: string, max = 200): string {
  const v = raw[key];
  const s = typeof v === 'string' ? v.trim() : '';
  if (s.length > max) throw new EntryError(CHECK, { [key]: `Keep this under ${max} characters.` });
  return s;
}

function parseEntry(raw: Raw, lockedMonths: readonly string[] = []): EntryInput {
  const date = str(raw, 'date', 10);
  const rate = str(raw, 'fxRate', 20).replace(/,/g, '');
  return {
    date,
    // blank: the date's own month, or the next one still open when that month has been reported and locked
    month: str(raw, 'month', 7) || liquidationMonthFor(date, lockedMonths),
    type: str(raw, 'type', 30) as EntryInput['type'],
    fromFund: str(raw, 'fromFund', 40),
    fromAccount: str(raw, 'fromAccount', 40),
    toFund: str(raw, 'toFund', 40),
    toAccount: str(raw, 'toAccount', 40),
    chargeFund: str(raw, 'chargeFund', 40),
    authorityRef: str(raw, 'authorityRef', 60),
    currency: str(raw, 'currency', 5) as EntryInput['currency'],
    amount: toCents(str(raw, 'amount', 30)),
    fxRate: rate ? Number(rate) : null,
    orNo: str(raw, 'orNo', 60),
    payee: str(raw, 'payee', 200),
    particulars: str(raw, 'particulars', 1000),
    ofwBeneficiary: str(raw, 'ofwBeneficiary', 200),
    uacsId: str(raw, 'uacsId', 40),
    programId: str(raw, 'programId', 60),
    docRef: str(raw, 'docRef', 200),
    stmtLineId: str(raw, 'stmtLineId', 60),
    notes: str(raw, 'notes', 2000),
    payor: str(raw, 'payor', 40),
    paid: raw.paid === undefined ? true : String(raw.paid) !== 'false',
    classification: str(raw, 'classification', 40),
    subclassification: str(raw, 'subclassification', 80),
    // naming a rate or an authority is saying which cash this came from, so re-stamping must leave it alone
    stamp: rate || str(raw, 'authorityRef', 60) ? 'PINNED' : 'AUTO',
  };
}

async function checked(db: Db, input: EntryInput): Promise<EntryValidation> {
  if (input.paid === false && !input.payor) throw new EntryError(CHECK, { payor: 'Choose who paid it — it is still owed to them.' });
  const v = validateEntry(input, await loadBooks(db));
  if (Object.keys(v.errors).length) throw new EntryError(CHECK, v.errors);
  return v;
}

/**
 * Reads the form and checks it against one load of the books, so a blank liquidation month can fall to the next
 * month still open before it is validated (Labor Attaché, 12 Oct 2026).
 */
async function parsedAndChecked(db: Db, raw: Raw): Promise<{ input: EntryInput; v: EntryValidation }> {
  const books = await loadBooks(db);
  const input = parseEntry(raw, books.lockedMonths);
  if (input.paid === false && !input.payor) throw new EntryError(CHECK, { payor: 'Choose who paid it — it is still owed to them.' });
  const v = validateEntry(input, books);
  if (Object.keys(v.errors).length) throw new EntryError(CHECK, v.errors);
  return { input, v };
}

async function assertYearOpen(db: Db, ...dates: string[]): Promise<void> {
  for (const year of new Set(dates.map((d) => Number(d.slice(0, 4))))) {
    if (await isYearClosed(db, year)) throw new EntryError(`${year} is closed. Corrections go in as a dated adjustment in the open year.`);
  }
}

function isUniqueViolation(e: unknown): boolean {
  for (let c: unknown = e, i = 0; c && i < 5; c = (c as { cause?: unknown }).cause, i++) {
    if ((c as { code?: string }).code === '23505') return true;
  }
  return false;
}

/** Inserts with the next free id, retrying if someone else took that id at the same moment. */
async function withNextId<T>(nextId: () => Promise<string>, insert: (id: string) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await insert(await nextId());
    } catch (e) {
      if (attempt < 2 && isUniqueViolation(e)) continue;
      throw e;
    }
  }
}

const sameFields = <T extends object>(a: T, b: T): boolean =>
  (Object.keys(a) as (keyof T)[]).every((k) => JSON.stringify(a[k] ?? null) === JSON.stringify(b[k] ?? null));

function reasonOf(raw: unknown, required: boolean): string {
  const reason = typeof raw === 'string' ? raw.trim().slice(0, 1000) : '';
  if (required && !reason) throw new EntryError('Say why this is being changed — it is kept in the history.', { reason: 'Enter the reason.' });
  return reason;
}

export interface EntryPermissions {
  canEdit: boolean;
  canApprove: boolean;
  canVoid: boolean;
  /** changing a posted entry needs a reason */
  reasonRequired: boolean;
}

function permissionsFor(user: CurrentUser, entry: LedgerEntry, meta: EntryMeta): EntryPermissions {
  // a Viewer reads only
  if (user.role === 'VIEWER') return { canEdit: false, canApprove: false, canVoid: false, reasonRequired: entry.status === 'POSTED' };
  const admin = user.role === 'ADMIN';
  // Drafts are a shared queue: any Staff may correct one until the Admin posts it, whoever typed it (Labor
  // Attache, 12 Nov 2026). Discarding someone else's work is not the same as fixing it, so voiding a draft
  // stays with its author and the Admin.
  const draft = entry.status === 'DRAFT';
  const ownDraft = draft && meta.createdBy === user.email;
  const open = entry.status !== 'VOID';
  return { canEdit: open && (admin || draft), canApprove: admin && draft, canVoid: open && (admin || ownDraft), reasonRequired: entry.status === 'POSTED' };
}

/** Staff always create a draft; an Admin chooses to post now or keep a draft. */
export async function createEntry(raw: Raw, intent: 'post' | 'draft'): Promise<LedgerEntry> {
  const user = await requireEditor();
  const db = await getDb();
  const { input, v } = await parsedAndChecked(db, raw);
  await assertYearOpen(db, input.date);
  const status = user.role === 'ADMIN' && intent === 'post' ? 'POSTED' : 'DRAFT';
  return withNextId(
    async () => nextEntryId(await entryIdsForMonth(db, input.date), input.date),
    async (id) => {
      const entry: LedgerEntry = { ...input, id, status, usd: v.usd, local: v.local };
      await insertEntry(db, entry, user.email);
      return entry;
    },
  );
}

export async function getEntryRecord(id: string): Promise<{ meta: EntryMeta; history: AuditEntry[]; permissions: EntryPermissions } | null> {
  const user = await requireNonAuditor();
  const db = await getDb();
  const found = await findEntry(db, id);
  if (!found) return null;
  return { meta: found.meta, history: await listAudit(db, 'ENTRY', id), permissions: permissionsFor(user, found.entry, found.meta) };
}

async function loadForChange(id: unknown) {
  const user = await requireEditor();
  const db = await getDb();
  const found = await findEntry(db, z.string().trim().min(1).max(60).parse(id));
  if (!found) throw new EntryError('That entry no longer exists.');
  return { user, db, entry: found.entry, can: permissionsFor(user, found.entry, found.meta) };
}

export async function updateEntry(id: unknown, raw: Raw): Promise<LedgerEntry> {
  const { user, db, entry, can } = await loadForChange(id);
  if (!can.canEdit) throw new EntryError(entry.status === 'VOID' ? 'A void entry cannot be edited.' : 'Only an Admin can edit an entry once it has been posted.');
  const reason = reasonOf(raw.reason, can.reasonRequired);
  const { input, v } = await parsedAndChecked(db, raw);
  await assertYearOpen(db, entry.date, input.date);
  const after: LedgerEntry = { ...input, id: entry.id, status: entry.status, usd: v.usd, local: v.local };
  if (sameFields(entry, after)) throw new EntryError('Nothing was changed.');
  await saveEntryEdit(db, entry, after, user.email, reason);
  return after;
}

/** Tick or untick "paid" (the payor has been paid back). Same permission as editing; kept in the history. */
export async function setEntryPaid(id: unknown, paid: boolean): Promise<void> {
  const { user, db, entry, can } = await loadForChange(id);
  if (!can.canEdit) throw new EntryError(entry.status === 'VOID' ? 'A void entry cannot be changed.' : 'Only an Admin can change an entry once it has been posted.');
  if (!entry.payor) throw new EntryError('This entry has no payor.');
  if ((entry.paid ?? true) === paid) return;
  await saveEntryEdit(db, entry, { ...entry, paid }, user.email, paid ? `Paid back to ${entry.payor}` : `Still owed to ${entry.payor}`);
}

export async function approveEntry(id: unknown): Promise<void> {
  const { user, db, entry, can } = await loadForChange(id);
  if (!can.canApprove) throw new EntryError(entry.status === 'DRAFT' ? 'Only an Admin can post entries.' : 'This entry is not waiting for approval.');
  await checked(db, entry);
  await assertYearOpen(db, entry.date);
  await setEntryStatus(db, entry, 'POSTED', user.email);
}

/** How many drafts one approval posts; the rest stay for the next click, so a mistake never runs away. */
export const BULK_LIMIT = 200;

/** Admins approve several drafts at once. Stops at the first that cannot be posted and says which. */
export async function approveEntries(ids: unknown[]): Promise<number> {
  await requireAdmin();
  const list = [...new Set(ids.filter((x): x is string => typeof x === 'string' && x.length > 0))].slice(0, BULK_LIMIT);
  if (!list.length) throw new EntryError('Select the drafts to approve.');
  let done = 0;
  for (const id of list) {
    try {
      await approveEntry(id);
      done += 1;
    } catch (e) {
      if (e instanceof EntryError) throw new EntryError(`${done} posted; ${id} was not — ${e.message}`);
      throw e;
    }
  }
  return done;
}

/**
 * Admins post every draft the Ledger filters are showing, not only the page in front of them. The filters come from
 * the page, so what is approved is what the Admin is looking at.
 */
export async function approveAllDrafts(raw: Raw): Promise<{ done: number; left: number }> {
  await requireAdmin();
  const filter = Object.fromEntries(LEDGER_FILTER_KEYS.map((k) => [k, str(raw, k, 200)]).filter(([, v]) => v)) as LedgerFilter;
  const books = await loadBooks(await getDb());
  const drafts = filterEntries(books.entries, { ...filter, status: 'DRAFT' }).map((e) => e.id);
  if (!drafts.length) throw new EntryError('There are no drafts to approve.');
  const done = await approveEntries(drafts.slice(0, BULK_LIMIT));
  return { done, left: Math.max(0, drafts.length - done) };
}

export async function voidEntry(id: unknown, rawReason: unknown): Promise<void> {
  const { user, db, entry, can } = await loadForChange(id);
  if (!can.canVoid) throw new EntryError('Only an Admin can void this entry.');
  const reason = reasonOf(rawReason, can.reasonRequired);
  await assertYearOpen(db, entry.date);
  await setEntryStatus(db, entry, 'VOID', user.email, reason);
}

function parseStatement(raw: Raw, banks: readonly string[]): Omit<StatementLine, 'id' | 'matchedLedgerIds'> {
  const debit = str(raw, 'debit', 30);
  const credit = str(raw, 'credit', 30);
  const balance = str(raw, 'runningBalance', 30);
  const line = {
    account: str(raw, 'account', 20),
    date: str(raw, 'date', 10),
    description: str(raw, 'description', 300),
    debit: debit ? toCents(debit) : 0,
    credit: credit ? toCents(credit) : 0,
    runningBalance: balance ? toCents(balance) : null,
    isSplit: raw.isSplit === 'on',
    fund: str(raw, 'fund', 40),
    authorityRef: str(raw, 'authorityRef', 60),
    type: str(raw, 'type', 30),
  };
  const errors: Record<string, string> = {};
  if (!banks.includes(line.account)) errors.account = 'Choose the bank account.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(line.date) || Number.isNaN(Date.parse(line.date))) errors.date = 'Enter the date.';
  if (!line.description) errors.description = 'Copy the description from the statement.';
  if (line.debit < 0) errors.debit = 'Enter the amount without a minus sign.';
  if (line.credit < 0) errors.credit = 'Enter the amount without a minus sign.';
  if (!errors.debit && !errors.credit && (line.debit > 0) === (line.credit > 0)) errors[line.debit > 0 ? 'credit' : 'debit'] = 'Enter either a debit or a credit.';
  if (Object.keys(errors).length) throw new EntryError(CHECK, errors);
  return line;
}

/** Any signed-in user can add a statement line (typed from the bank's statement). */
export async function createStatementLine(raw: Raw): Promise<StatementLine> {
  const user = await requireEditor();
  const db = await getDb();
  const input = parseStatement(raw, bankAccounts(await loadBooks(db)));
  await assertYearOpen(db, input.date);
  return withNextId(
    async () => nextStatementId(await statementIdsFor(db, input.account, input.date), input.account, input.date),
    async (id) => {
      const line: StatementLine = { ...input, id, matchedLedgerIds: [] };
      await insertStatement(db, line, user.email);
      return line;
    },
  );
}

export async function getStatementForEdit(id: string): Promise<{ line: StatementLine; history: AuditEntry[] } | null> {
  await requireAdmin();
  const db = await getDb();
  const line = await findStatement(db, id);
  return line ? { line, history: await listAudit(db, 'STATEMENT', id) } : null;
}

/** Admins only, with a reason. */
export async function updateStatementLine(id: unknown, raw: Raw): Promise<StatementLine> {
  const admin = await requireAdmin();
  const db = await getDb();
  const before = await findStatement(db, z.string().trim().min(1).max(60).parse(id));
  if (!before) throw new EntryError('That statement line no longer exists.');
  const reason = reasonOf(raw.reason, true);
  const input = parseStatement(raw, bankAccounts(await loadBooks(db)));
  await assertYearOpen(db, before.date, input.date);
  const after: StatementLine = { ...input, id: before.id, matchedLedgerIds: before.matchedLedgerIds };
  if (sameFields(before, after)) throw new EntryError('Nothing was changed.');
  await saveStatementEdit(db, before, after, admin.email, reason);
  return after;
}
