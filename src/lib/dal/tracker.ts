import 'server-only';
import { cache } from 'react';
import { loadBooks } from '@/lib/db/books';
import { findEntry, saveEntryEdit } from '@/lib/db/entries';
import { getDb } from '@/lib/db/client';
import { listLocalHires, replaceLocalHires } from '@/lib/db/localHires';
import { listPayors, replacePayors } from '@/lib/db/payors';
import {
  buildTracker, laterConversions, localHireFunds, parseLocalHires, payables, restampFrom, restampPlan, localToUsd, toCents, trackerConfig, trackerEntryInputs, trackerOn, usdToLocal,
  type LedgerEntry, type LocalHire, type PayablePayor, type PaymentPart, type RestampPlan, type Tracker, type TrackerInput,
} from '@/lib/engine';
import { getBooks } from './books';
import { createEntry, EntryError } from './entries';
import { postToday } from './post';
import { requireAdmin, requireEditor, requireNonAuditor } from './session';

/** A sub-account's tracker for the signed-in user; null when the sub-account has none (built-in or unknown). */
export const getTracker = cache(async (fund: string, month?: string): Promise<Tracker | null> => {
  await requireNonAuditor();
  const books = await getBooks();
  if (!trackerConfig(books, fund)) return null;
  return buildTracker(books, { today: await postToday(), month, fund });
});

/** What the office owes the staff who paid out of their own pocket, across every tracker. */
export const getPayables = cache(async (includePaid = false): Promise<PayablePayor[]> => {
  await requireNonAuditor();
  return payables(await getBooks(), { includePaid });
});

export const getPayors = cache(async (): Promise<string[]> => {
  await requireNonAuditor();
  return listPayors(await getDb());
});

/** Admins only. One name per line; blank lines and repeats are dropped. */
export async function savePayors(raw: unknown): Promise<string[]> {
  await requireAdmin();
  const names = [...new Set(String(typeof raw === 'string' ? raw : '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean))];
  if (names.length > 50) throw new EntryError('Keep the list under 50 names.');
  if (names.some((n) => n.length > 40)) throw new EntryError('Keep each name under 40 characters.');
  await replacePayors(await getDb(), names);
  return names;
}

/** The local hires and what each is due a month (the payslip sheet), for the Local Hire pages. */
export const getLocalHires = cache(async (): Promise<LocalHire[]> => {
  await requireNonAuditor();
  return listLocalHires(await getDb());
});

/** Admins only. The payslip sheet pasted whole; it replaces the list, and is refused if any line does not read. */
export async function saveLocalHires(raw: unknown): Promise<LocalHire[]> {
  await requireAdmin();
  const db = await getDb();
  const { hires, errors } = parseLocalHires(typeof raw === 'string' ? raw.slice(0, 50_000) : '', localHireFunds(await loadBooks(db)));
  if (errors.length) throw new EntryError(errors.slice(0, 8).join(' '));
  if (hires.length > 200) throw new EntryError('Keep the list under 200 people.');
  await replaceLocalHires(db, hires);
  return hires;
}

type Raw = Record<string, unknown>;
const text = (raw: Raw, key: string, max = 1000) => (typeof raw[key] === 'string' ? (raw[key] as string).trim().slice(0, max) : '');

/**
 * A payment that spans two cash lots: the parts are offered for confirmation, and saved only when the form comes
 * back with confirmSplit (Labor Attaché, 16 Sep 2026).
 */
export class SplitProposed extends Error {
  constructor(readonly parts: PaymentPart[], readonly currency: 'LOCAL' | 'USD', readonly warnings: string[] = []) {
    super(parts.length > 1 ? 'This payment is larger than the cash drawn under one authority.' : 'Please check this payment before saving.');
  }
}

/** A line typed into a tracker, saved through the normal entry workflow (drafts for Staff). */
export async function createTrackerEntry(raw: Raw, intent: 'post' | 'draft'): Promise<LedgerEntry> {
  await requireEditor();
  const fund = text(raw, 'fund', 20);
  const db = await getDb();
  const books = await loadBooks(db);
  if (!trackerConfig(books, fund)) throw new EntryError('Unknown sub-account.');
  const tracker = buildTracker(books, { today: await postToday(), fund });
  const payors = await listPayors(db);
  const rate = text(raw, 'fxRate', 20).replace(/,/g, '');
  const t: TrackerInput = {
    date: text(raw, 'date', 10),
    orNo: text(raw, 'orNo', 60),
    payee: text(raw, 'payee', 200),
    uacsId: text(raw, 'uacsId', 40),
    particulars: text(raw, 'particulars', 1000),
    programId: text(raw, 'programId', 40),
    classification: text(raw, 'classification', 40),
    subclassification: text(raw, 'subclassification', 80),
    ofwBeneficiary: text(raw, 'ofwBeneficiary', 200),
    debit: text(raw, 'debit') ? toCents(text(raw, 'debit')) : 0,
    credit: text(raw, 'credit') ? toCents(text(raw, 'credit')) : 0,
    currency: text(raw, 'currency') === 'USD' ? 'USD' : 'LOCAL',
    payor: text(raw, 'payor', 40),
    paid: text(raw, 'paid') !== 'false',
    fxRate: rate ? Number(rate) : null,
    authorityRef: text(raw, 'authorityRef', 60),
  };
  if (t.payor && !payors.includes(t.payor)) throw new EntryError('Check the highlighted fields.', { payor: 'Choose a name from the list.' });
  // one receipt paid from cash drawn under two authorities needs a row per part (rulebook §6)
  const receipt = `RCPT-${t.date.replace(/-/g, '')}-${crypto.randomUUID().slice(0, 6)}`;
  // stamped from the cash held on the entry’s own date, not today’s (a backdated entry otherwise took today’s rate)
  const { inputs, parts, errors } = trackerEntryInputs(t, trackerOn(tracker, books, fund, t.date), receipt, books.lockedMonths);
  const [input] = inputs;
  if (!input) throw new EntryError('Check the highlighted fields.', errors);
  // the split is shown before it is saved, never applied silently
  const warnings = input.type === 'EXPENSE' && t.currency === 'LOCAL' ? laterConversions(books, fund, t.date, parts) : [];
  if ((parts.length > 1 || warnings.length) && text(raw, 'confirmSplit') !== 'yes') throw new SplitProposed(parts, t.currency, warnings);

  const side = input.type === 'EXPENSE' ? 'credit' : 'debit';
  try {
    const saved: LedgerEntry[] = [];
    for (const part of inputs) {
      saved.push(await createEntry({
        ...part,
        amount: (part.amount / 100).toFixed(2),
        fxRate: part.fxRate === null ? '' : String(part.fxRate),
        paid: part.paid === false ? 'false' : 'true',
      }, intent));
    }
    return saved[0];
  } catch (e) {
    // the entry form's field names → this form's
    if (e instanceof EntryError) {
      const renamed: Record<string, string> = {};
      for (const [k, v] of Object.entries(e.fieldErrors)) {
        const field = k === 'amount' ? side : ['fromAccount', 'toAccount', 'fromFund', 'toFund'].includes(k) ? 'currency' : k === 'uacsId' && tracker.kind === 'AF' ? 'classification' : k;
        renamed[field] ??= v;
      }
      throw new EntryError(e.message, renamed);
    }
    throw e;
  }
}

// ---- re-stamping a month ----

/**
 * What re-stamping a liquidation month would change: the authority and FX rate of each payment the app stamped
 * itself, moved onto the cash lot that actually funded it. Read-only.
 */
export async function getRestampPlan(fund: string, month: string): Promise<RestampPlan> {
  await requireNonAuditor();
  const books = await loadBooks(await getDb());
  if (!trackerConfig(books, fund)) throw new EntryError('Unknown sub-account.');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new EntryError('Choose the liquidation month.');
  return restampPlan(books, fund, month);
}

/**
 * Applies it. Each payment goes through the ordinary posted-entry edit, so every move leaves an audit row with the
 * authority and rate it had before. Amounts, dates and classifications are untouched; only which cash paid it.
 * A month an Admin has locked is refused — it has been reported.
 */
export async function applyRestamp(raw: Raw): Promise<{ month: string; fund: string; moved: string[] }> {
  const admin = await requireAdmin();
  const fund = text(raw, 'fund', 20);
  const month = text(raw, 'month', 7);
  const db = await getDb();
  const books = await loadBooks(db);
  if (!trackerConfig(books, fund)) throw new EntryError('Unknown sub-account.');
  if (books.lockedMonths.includes(month)) throw new EntryError(`${month} is locked — it has been reported. Reopen it in Settings first.`);
  const plan = restampPlan(books, fund, month);
  if (!plan.allowed) throw new EntryError(`${month} is before ${restampFrom(books)}; those months stand as they are.`);
  if (!plan.changes.length) throw new EntryError('Every payment in that month is already charged to the cash that funded it.');

  const moved: string[] = [];
  for (const c of plan.changes) {
    const found = await findEntry(db, c.id);
    // somebody changed it between the plan and now: stop rather than write against a stale plan
    if (!found) throw new EntryError(`${c.id} no longer exists — open the plan again.`);
    const before = found.entry;
    if (before.authorityRef !== c.from.authorityRef || (before.fxRate ?? null) !== c.from.fxRate) {
      throw new EntryError(`${c.id} has changed since the plan was read — open it again.`);
    }
    const rate = c.to.fxRate;
    const after: LedgerEntry = {
      ...before,
      authorityRef: c.to.authorityRef,
      fxRate: rate,
      usd: before.currency === 'LOCAL' && rate ? localToUsd(before.amount, rate) : before.usd,
      local: before.currency === 'LOCAL' ? before.amount : rate ? usdToLocal(before.amount, rate) : before.local,
    };
    await saveEntryEdit(db, before, after, admin.email,
      `Re-stamped ${month}: charged to the cash that funded it (rulebook §6) — was ${c.from.authorityRef} @ ${c.from.fxRate ?? '—'}. Amount and date unchanged.`);
    moved.push(c.id);
  }
  return { month, fund, moved };
}
