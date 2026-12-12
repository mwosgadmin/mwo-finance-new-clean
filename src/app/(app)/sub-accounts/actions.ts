'use server';

import { EntryError, setEntryPaid } from '@/lib/dal/entries';
import { applyRestamp, createTrackerEntry, saveLocalHires, savePayors, SplitProposed } from '@/lib/dal/tracker';
import { formError, refreshAll, saved } from '@/lib/form-action';

export type SplitPart = { authorityRef: string; rate: number | null; amount: number; ahead: boolean };
export type TrackerFormState = {
  ok?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
  savedId?: string;
  /** the payment spans two cash lots: shown for confirmation before anything is saved */
  split?: { parts: SplitPart[]; currency: 'LOCAL' | 'USD'; warnings: string[] };
} | undefined;

const SHOWN = [EntryError];

export async function addTrackerEntryAction(_prev: TrackerFormState, formData: FormData): Promise<TrackerFormState> {
  try {
    const entry = await createTrackerEntry(Object.fromEntries(formData), formData.get('intent') === 'post' ? 'post' : 'draft');
    refreshAll();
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
    if (e instanceof SplitProposed) return { error: e.message, split: { parts: e.parts, currency: e.currency, warnings: e.warnings } };
    return formError(e, SHOWN);
  }
}

export async function setPaidAction(_prev: TrackerFormState, formData: FormData): Promise<TrackerFormState> {
  return saved(async () => { await setEntryPaid(formData.get('id'), formData.get('paid') === 'true'); return 'Saved.'; }, SHOWN);
}

export async function savePayorsAction(_prev: TrackerFormState, formData: FormData): Promise<TrackerFormState> {
  return saved(async () => {
    const names = await savePayors(formData.get('names'));
    return `Saved ${names.length} ${names.length === 1 ? 'name' : 'names'}.`;
  }, SHOWN);
}

export async function saveLocalHiresAction(_prev: TrackerFormState, formData: FormData): Promise<TrackerFormState> {
  return saved(async () => {
    const hires = await saveLocalHires(formData.get('sheet'));
    return `Saved ${hires.length} ${hires.length === 1 ? 'person' : 'people'}.`;
  }, SHOWN);
}

/** Re-stamp a liquidation month: move each app-stamped payment onto the cash lot that funded it. */
export async function restampAction(_prev: TrackerFormState, formData: FormData): Promise<TrackerFormState> {
  return saved(async () => {
    const { month, moved } = await applyRestamp(Object.fromEntries(formData));
    return `${month} re-stamped: ${moved.length} ${moved.length === 1 ? 'payment' : 'payments'} moved onto the cash that funded them.`;
  }, SHOWN);
}
