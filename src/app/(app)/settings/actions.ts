'use server';

import { redirect } from 'next/navigation';
import { PostSettingsError, savePostSettings } from '@/lib/dal/post';
import {
  addAuthority, addBankAccount, addFund, addLine, changeProgram, changeUacs, closeYear, removeBankAccount, removeFund, removeLine, reopenYear, saveAuthority,
  saveBankAccount, saveFund, saveLine, setMonthLock, SettingsError,
} from '@/lib/dal/settings';
import { formError, refreshAll, saved, type FormState } from '@/lib/form-action';

export type SettingsFormState = FormState;

const SHOWN = [SettingsError, PostSettingsError];
const save = (work: () => Promise<string | NonNullable<FormState>>) => saved(work, SHOWN);
const raw = (formData: FormData) => Object.fromEntries(formData);

export async function savePostAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  return save(async () => {
    const { currencyChanged, relabelled } = await savePostSettings(raw(formData));
    return currencyChanged && relabelled ? `Saved. ${relabelled} entries now read in the new currency.` : 'Saved.';
  });
}

export async function addBankAccountAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  return save(async () => `Added ${await addBankAccount(raw(formData))}.`);
}

export async function removeBankAccountAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  return save(async () => `Deleted ${await removeBankAccount(raw(formData))}.`);
}

export async function removeFundAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  return save(async () => `Deleted ${await removeFund(raw(formData))}.`);
}

export async function uacsAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  return save(() => changeUacs(raw(formData)));
}

export async function programAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  return save(() => changeProgram(raw(formData)));
}

export async function saveBankAccountAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  return save(async () => { await saveBankAccount(raw(formData)); return 'Saved.'; });
}

export async function addFundAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  return save(async () => `Added ${await addFund(raw(formData))}.`);
}

export async function saveFundAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  return save(async () => { await saveFund(raw(formData)); return 'Saved.'; });
}

export async function addAuthorityAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  let ref: string;
  let posted: string[];
  try {
    ({ ref, posted } = await addAuthority(raw(formData)));
    refreshAll();
  } catch (e) {
    return formError(e, SHOWN);
  }
  // the remittance and its variance are shown on the authority's own page, so say they were posted on the way there
  redirect(`/settings/authorities/${encodeURIComponent(ref)}${posted.length ? `?posted=${posted.join(',')}` : ''}`);
}

export async function saveAuthorityAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  return save(async () => { await saveAuthority(raw(formData)); return 'Saved.'; });
}

export async function lineAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  return save(async () => {
    const intent = formData.get('intent');
    if (intent === 'add') await addLine(raw(formData));
    else if (intent === 'save') await saveLine(raw(formData));
    else if (intent === 'remove') await removeLine(raw(formData));
    else return { error: 'Unknown change.' };
    return intent === 'add' ? 'Line added.' : intent === 'remove' ? 'Line removed.' : 'Line saved.';
  });
}

export async function yearAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  return save(async () => {
    const intent = formData.get('intent');
    if (intent === 'close') {
      const year = await closeYear(raw(formData));
      return `${year} is closed. Entries dated ${year} can no longer be added or changed.`;
    }
    if (intent === 'reopen') return `${await reopenYear(raw(formData))} is open again.`;
    return { error: 'Unknown change.' };
  });
}

/** Lock a liquidation month that has been reported, or reopen one. */
export async function monthLockAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  return save(async () => {
    const { month, locked } = await setMonthLock(raw(formData));
    return locked
      ? `${month} is locked. Transactions can still be dated in ${month}; they will be reported in the next open month.`
      : `${month} is open again and can take new entries.`;
  });
}
