'use client';

import Link from 'next/link';
import { startTransition, useActionState } from 'react';
import { BUTTON, Field, FormMessage, PRIMARY } from '@/components/form-message';
import { FIELD } from '@/components/ledger';
import type { StatementLine } from '@/lib/engine/types';
import type { LedgerFormState } from './actions';

interface Props {
  mode: 'new' | 'edit';
  initial: Partial<StatementLine>;
  funds: { id: string; name: string }[];
  /** the post's bank accounts (Settings → Accounts) */
  banks: { id: string; label: string }[];
  action: (state: LedgerFormState, formData: FormData) => Promise<LedgerFormState>;
  cancelHref: string;
}

const amountText = (cents?: number | null) => (cents ? (cents / 100).toFixed(2) : '');

export function StatementForm({ mode, initial, funds, banks, action, cancelHref }: Props) {
  const [state, submit, pending] = useActionState(action, undefined);
  const errors = state?.fieldErrors ?? {};

  function onSubmit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    startTransition(() => submit(fd));
  }
  const input = (name: string) => ({ id: name, name, 'aria-invalid': errors[name] ? true : undefined, 'aria-describedby': errors[name] ? `${name}-error` : undefined, className: FIELD });

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <fieldset className="grid gap-3 rounded-lg border border-line bg-surface p-4 sm:grid-cols-3">
        <legend className="px-1 text-sm font-medium">As printed on the bank statement</legend>
        <Field label="Account" name="account" error={errors.account}>
          <select {...input('account')} defaultValue={initial.account ?? banks[0]?.id ?? ''}>
            {banks.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </Field>
        <Field label="Date" name="date" error={errors.date}>
          <input {...input('date')} type="date" defaultValue={initial.date} />
        </Field>
        <Field label="Balance after (optional)" name="runningBalance" error={errors.runningBalance}>
          <input {...input('runningBalance')} inputMode="decimal" defaultValue={amountText(initial.runningBalance)} className={`${FIELD} tabular`} />
        </Field>
        <Field label="Description" name="description" error={errors.description} className="sm:col-span-3">
          <input {...input('description')} defaultValue={initial.description} />
        </Field>
        <Field label="Debit (money out)" name="debit" error={errors.debit}>
          <input {...input('debit')} inputMode="decimal" defaultValue={amountText(initial.debit)} placeholder="0.00" className={`${FIELD} tabular`} />
        </Field>
        <Field label="Credit (money in)" name="credit" error={errors.credit}>
          <input {...input('credit')} inputMode="decimal" defaultValue={amountText(initial.credit)} placeholder="0.00" className={`${FIELD} tabular`} />
        </Field>
        <div className="flex items-center gap-2 pt-5 text-sm">
          <input id="isSplit" name="isSplit" type="checkbox" defaultChecked={initial.isSplit} />
          <label htmlFor="isSplit">Split across several entries</label>
        </div>
      </fieldset>

      <fieldset className="grid gap-3 rounded-lg border border-line bg-surface p-4 sm:grid-cols-2">
        <legend className="px-1 text-sm font-medium">What it is for (optional — helps when posting it)</legend>
        <Field label="Sub-account" name="fund" error={errors.fund}>
          <select {...input('fund')} defaultValue={initial.fund ?? ''}>
            <option value="">Not sure yet</option>
            {funds.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </Field>
        <Field label="ADA / ADL" name="authorityRef" error={errors.authorityRef}>
          <input {...input('authorityRef')} defaultValue={initial.authorityRef} placeholder="ADA-1234" />
        </Field>
      </fieldset>

      {mode === 'edit' && (
        <Field label="Reason for the change (kept in the history)" name="reason" error={errors.reason} className="rounded-lg border border-line bg-surface p-4">
          <textarea {...input('reason')} rows={2} required />
        </Field>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={pending} className={PRIMARY}>{pending ? 'Saving…' : mode === 'new' ? 'Add statement line' : 'Save changes'}</button>
        <Link href={cancelHref} className={`${BUTTON} border-transparent`}>Cancel</Link>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
