'use server';

import { revalidatePath } from 'next/cache';
import { redirect, unstable_rethrow } from 'next/navigation';
import { PostSettingsError, savePostSettings } from '@/lib/dal/post';
import {
  addAuthority, addBankAccount, addFund, addLine, changeProgram, changeUacs, closeYear, removeBankAccount, removeFund, removeLine, reopenYear, saveAuthority,
  saveBankAccount, saveFund, saveLine, setMonthLock, SettingsError,
} from '@/lib/dal/settings';

export type SettingsFormState = { ok?: string; error?: string } | undefined;

function failed(e: unknown): SettingsFormState {
  unstable_rethrow(e);
  if (e instanceof SettingsError || e instanceof PostSettingsError) return { error: e.message };
  console.error(e);
  return { error: 'Something went wrong. Please try again.' };
}

const raw = (formData: FormData) => Object.fromEntries(formData);
/** Reference data feeds every page and report. */
const refresh = () => revalidatePath('/', 'layout');

export async function savePostAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  try {
    const { currencyChanged, relabelled } = await savePostSettings(raw(formData));
    refresh();
    return { ok: currencyChanged && relabelled ? `Saved. ${relabelled} entries now read in the new currency.` : 'Saved.' };
  } catch (e) {
    return failed(e);
  }
}

export async function addBankAccountAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  try {
    const id = await addBankAccount(raw(formData));
    refresh();
    return { ok: `Added ${id}.` };
  } catch (e) {
    return failed(e);
  }
}

export async function removeBankAccountAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  try {
    const id = await removeBankAccount(raw(formData));
    refresh();
    return { ok: `Deleted ${id}.` };
  } catch (e) {
    return failed(e);
  }
}

export async function removeFundAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  try {
    const id = await removeFund(raw(formData));
    refresh();
    return { ok: `Deleted ${id}.` };
  } catch (e) {
    return failed(e);
  }
}

export async function uacsAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  try {
    const ok = await changeUacs(raw(formData));
    refresh();
    return { ok };
  } catch (e) {
    return failed(e);
  }
}

export async function programAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  try {
    const ok = await changeProgram(raw(formData));
    refresh();
    return { ok };
  } catch (e) {
    return failed(e);
  }
}

export async function saveBankAccountAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  try {
    await saveBankAccount(raw(formData));
    refresh();
    return { ok: 'Saved.' };
  } catch (e) {
    return failed(e);
  }
}

export async function addFundAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  try {
    const id = await addFund(raw(formData));
    refresh();
    return { ok: `Added ${id}.` };
  } catch (e) {
    return failed(e);
  }
}

export async function saveFundAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  try {
    await saveFund(raw(formData));
    refresh();
    return { ok: 'Saved.' };
  } catch (e) {
    return failed(e);
  }
}

export async function addAuthorityAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  let ref: string;
  let posted: string[];
  try {
    ({ ref, posted } = await addAuthority(raw(formData)));
    refresh();
  } catch (e) {
    return failed(e);
  }
  // the remittance and its variance are shown on the authority's own page, so say they were posted on the way there
  redirect(`/settings/authorities/${encodeURIComponent(ref)}${posted.length ? `?posted=${posted.join(',')}` : ''}`);
}

export async function saveAuthorityAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  try {
    await saveAuthority(raw(formData));
    refresh();
    return { ok: 'Saved.' };
  } catch (e) {
    return failed(e);
  }
}

export async function lineAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  try {
    const intent = formData.get('intent');
    if (intent === 'add') await addLine(raw(formData));
    else if (intent === 'save') await saveLine(raw(formData));
    else if (intent === 'remove') await removeLine(raw(formData));
    else return { error: 'Unknown change.' };
    refresh();
    return { ok: intent === 'add' ? 'Line added.' : intent === 'remove' ? 'Line removed.' : 'Line saved.' };
  } catch (e) {
    return failed(e);
  }
}

export async function yearAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  try {
    const intent = formData.get('intent');
    if (intent === 'close') {
      const year = await closeYear(raw(formData));
      refresh();
      return { ok: `${year} is closed. Entries dated ${year} can no longer be added or changed.` };
    }
    if (intent === 'reopen') {
      const year = await reopenYear(raw(formData));
      refresh();
      return { ok: `${year} is open again.` };
    }
    return { error: 'Unknown change.' };
  } catch (e) {
    return failed(e);
  }
}

/** Lock a liquidation month that has been reported, or reopen one. */
export async function monthLockAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  try {
    const { month, locked } = await setMonthLock(raw(formData));
    refresh();
    return {
      ok: locked
        ? `${month} is locked. Transactions can still be dated in ${month}; they will be reported in the next open month.`
        : `${month} is open again and can take new entries.`,
    };
  } catch (e) {
    return failed(e);
  }
}
