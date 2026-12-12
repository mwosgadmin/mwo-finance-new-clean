'use server';

import { revalidatePath } from 'next/cache';
import { redirect, unstable_rethrow } from 'next/navigation';
import {
  approveAllDrafts, approveEntries, approveEntry, createEntry, createStatementLine, EntryError, updateEntry, updateStatementLine, voidEntry,
} from '@/lib/dal/entries';

export type LedgerFormState = { ok?: string; error?: string; fieldErrors?: Record<string, string> } | undefined;

function failed(e: unknown): LedgerFormState {
  unstable_rethrow(e); // let sign-in redirects through
  if (e instanceof EntryError) return { error: e.message, fieldErrors: e.fieldErrors };
  console.error(e);
  return { error: 'Something went wrong. Please try again.' };
}

/** Balances, cards, checks and lists all read the Ledger. */
const refreshAll = () => revalidatePath('/', 'layout');
const entryPath = (id: string) => `/ledgers/${encodeURIComponent(id)}`;
const statementsPath = (line: { account: string; date: string }) => `/ledgers/statements?account=${line.account}&month=${line.date.slice(0, 7)}`;

export async function createEntryAction(_prev: LedgerFormState, formData: FormData): Promise<LedgerFormState> {
  let id: string;
  try {
    id = (await createEntry(Object.fromEntries(formData), formData.get('intent') === 'post' ? 'post' : 'draft')).id;
  } catch (e) {
    return failed(e);
  }
  refreshAll();
  redirect(entryPath(id));
}

export async function updateEntryAction(_prev: LedgerFormState, formData: FormData): Promise<LedgerFormState> {
  let id: string;
  try {
    id = (await updateEntry(formData.get('id'), Object.fromEntries(formData))).id;
  } catch (e) {
    return failed(e);
  }
  refreshAll();
  redirect(entryPath(id));
}

export async function approveEntryAction(_prev: LedgerFormState, formData: FormData): Promise<LedgerFormState> {
  try {
    await approveEntry(formData.get('id'));
  } catch (e) {
    return failed(e);
  }
  refreshAll();
  return { ok: 'Approved and posted to the books.' };
}

export async function bulkApproveAction(_prev: LedgerFormState, formData: FormData): Promise<LedgerFormState> {
  try {
    // "all" posts every draft the current filters show, not only the page
    if (formData.get('scope') === 'all') {
      const { done, left } = await approveAllDrafts(Object.fromEntries(formData));
      refreshAll();
      return { ok: `Approved and posted ${done} ${done === 1 ? 'entry' : 'entries'}.${left ? ` ${left} left — approve again to continue.` : ''}` };
    }
    const n = await approveEntries(formData.getAll('ids'));
    refreshAll();
    return { ok: `Approved and posted ${n} ${n === 1 ? 'entry' : 'entries'}.` };
  } catch (e) {
    return failed(e);
  }
}

export async function voidEntryAction(_prev: LedgerFormState, formData: FormData): Promise<LedgerFormState> {
  try {
    await voidEntry(formData.get('id'), formData.get('reason'));
  } catch (e) {
    return failed(e);
  }
  refreshAll();
  return { ok: 'Voided. It no longer counts in any balance or report.' };
}

export async function createStatementAction(_prev: LedgerFormState, formData: FormData): Promise<LedgerFormState> {
  let path: string;
  try {
    path = statementsPath(await createStatementLine(Object.fromEntries(formData)));
  } catch (e) {
    return failed(e);
  }
  refreshAll();
  redirect(path);
}

export async function updateStatementAction(_prev: LedgerFormState, formData: FormData): Promise<LedgerFormState> {
  let path: string;
  try {
    path = statementsPath(await updateStatementLine(formData.get('id'), Object.fromEntries(formData)));
  } catch (e) {
    return failed(e);
  }
  refreshAll();
  redirect(path);
}
