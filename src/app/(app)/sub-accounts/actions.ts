'use server';

import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { EntryError, setEntryPaid } from '@/lib/dal/entries';
import { applyRestamp, createTrackerEntry, saveLocalHires, savePayors, SplitProposed } from '@/lib/dal/tracker';

export type SplitPart = { authorityRef: string; rate: number | null; amount: number; ahead: boolean };
export type TrackerFormState = {
  ok?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
  savedId?: string;
  /** the payment spans two cash lots: shown for confirmation before anything is saved */
  split?: { parts: SplitPart[]; currency: 'LOCAL' | 'USD'; warnings: string[] };
} | undefined;

function failed(e: unknown): TrackerFormState {
  unstable_rethrow(e);
  if (e instanceof SplitProposed) return { error: e.message, split: { parts: e.parts, currency: e.currency, warnings: e.warnings } };
  if (e instanceof EntryError) return { error: e.message, fieldErrors: e.fieldErrors };
  console.error(e);
  return { error: 'Something went wrong. Please try again.' };
}

export async function addTrackerEntryAction(_prev: TrackerFormState, formData: FormData): Promise<TrackerFormState> {
  try {
    const entry = await createTrackerEntry(Object.fromEntries(formData), formData.get('intent') === 'post' ? 'post' : 'draft');
    revalidatePath('/', 'layout');
    // say which cash the app took it from, so a wrong date or rate shows up now rather than at month-end
    const from = entry.fxRate
      ? ` Converted at ${entry.fxRate.toFixed(4)}${entry.authorityRef ? `, the cash drawn under ${entry.authorityRef}` : ''}.`
      : '';
    return {
      ok: entry.status === 'POSTED'
        ? `Added ${entry.id} to the books.${from}`
        : `Saved ${entry.id} as a draft — an Admin approves it before it counts.${from}`,
      savedId: entry.id,
    };
  } catch (e) {
    return failed(e);
  }
}

export async function setPaidAction(_prev: TrackerFormState, formData: FormData): Promise<TrackerFormState> {
  try {
    await setEntryPaid(formData.get('id'), formData.get('paid') === 'true');
    revalidatePath('/', 'layout');
    return { ok: 'Saved.' };
  } catch (e) {
    return failed(e);
  }
}

export async function savePayorsAction(_prev: TrackerFormState, formData: FormData): Promise<TrackerFormState> {
  try {
    const names = await savePayors(formData.get('names'));
    revalidatePath('/', 'layout');
    return { ok: `Saved ${names.length} ${names.length === 1 ? 'name' : 'names'}.` };
  } catch (e) {
    return failed(e);
  }
}

export async function saveLocalHiresAction(_prev: TrackerFormState, formData: FormData): Promise<TrackerFormState> {
  try {
    const hires = await saveLocalHires(formData.get('sheet'));
    revalidatePath('/', 'layout');
    return { ok: `Saved ${hires.length} ${hires.length === 1 ? 'person' : 'people'}.` };
  } catch (e) {
    return failed(e);
  }
}

/** Re-stamp a liquidation month: move each app-stamped payment onto the cash lot that funded it. */
export async function restampAction(_prev: TrackerFormState, formData: FormData): Promise<TrackerFormState> {
  try {
    const { month, moved } = await applyRestamp(Object.fromEntries(formData));
    revalidatePath('/', 'layout');
    return { ok: `${month} re-stamped: ${moved.length} ${moved.length === 1 ? 'payment' : 'payments'} moved onto the cash that funded them.` };
  } catch (e) {
    return failed(e);
  }
}
