'use client';

import Link from 'next/link';
import { startTransition, useActionState, useState } from 'react';
import { FIELD, typeLabel } from '@/components/ledger';
import { SearchSelect } from '@/components/search-select';
import { rate as formatRate } from '@/lib/format';
import { BUTTON, Field, FormMessage, PRIMARY } from '@/components/form-message';
import { TXN_TYPES, TYPE_RULE } from '@/lib/engine/entryRules';
import { liquidationMonthFor, monthOf } from '@/lib/engine/ledger';
import { formatCents, localToUsd, toCents } from '@/lib/engine/money';
import type { LedgerEntry, TxnType } from '@/lib/engine/types';
import type { LedgerFormState } from './actions';
import type { EntryFormOptions } from './form-options';

interface Props {
  mode: 'new' | 'edit';
  isAdmin: boolean;
  /** editing a posted entry */
  reasonRequired?: boolean;
  initial: Partial<LedgerEntry>;
  options: EntryFormOptions;
  action: (state: LedgerFormState, formData: FormData) => Promise<LedgerFormState>;
  cancelHref: string;
}

export function EntryForm({ mode, isAdmin, reasonRequired, initial, options, action, cancelHref }: Props) {
  const [state, submit, pending] = useActionState(action, undefined);
  // Every field keeps its own value (uncontrolled), so a rejected save never loses what was typed.
  // These copies only drive the hints, the USD preview and the statement-line choices.
  const [type, setType] = useState<TxnType>(initial.type ?? 'EXPENSE');
  const [fromAccount, setFromAccount] = useState(initial.fromAccount ?? 'COH-LOCAL');
  const [toAccount, setToAccount] = useState(initial.toAccount ?? 'EXTERNAL');
  const [currency, setCurrency] = useState<string>(initial.currency ?? 'LOCAL');
  const [amount, setAmount] = useState(initial.amount ? (initial.amount / 100).toFixed(2) : '');
  const [fxRate, setFxRate] = useState(initial.fxRate ? formatRate(initial.fxRate) : '');
  const [date, setDate] = useState(initial.date ?? '');
  // which sub-account the entry is charged to decides which categories are offered
  const [funds, setFunds] = useState({ fromFund: initial.fromFund ?? '', toFund: initial.toFund ?? '', chargeFund: initial.chargeFund ?? '' });
  const errors = state?.fieldErrors ?? {};

  const cents = toCents(amount);
  const rate = Number(fxRate.replace(/,/g, ''));
  const needsRate = currency === 'LOCAL' || fromAccount === 'COH-LOCAL' || toAccount === 'COH-LOCAL';
  const usdPreview = currency === 'LOCAL' && cents > 0 && rate > 0 ? `≈ USD ${formatCents(localToUsd(cents, rate))}` : undefined;
  /*
   * An AKSYON Fund expense is coded to an AF column; everything else to a UACS category — never both in one list.
   * The charged sub-account decides, else the one that paid. The category the entry already carries is always kept
   * in the list, so an edit cannot lose it.
   */
  const charged = funds.chargeFund || funds.fromFund || funds.toFund;
  const afFund = options.afFunds.includes(charged);
  const cur = options.currency;
  const uacsOptions = options.uacs
    .filter((u) => /^AF-\d\d$/.test(u.id) === afFund || u.id === initial.uacsId)
    .map((u) => ({ value: u.id, label: u.name }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const lines = options.statementLines.filter((l) => l.account === fromAccount || l.account === toAccount || l.id === initial.stmtLineId);

  // submit without React's automatic form reset, so a rejected entry keeps what was typed
  function onSubmit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    const submitter = (ev.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (submitter?.name) fd.set(submitter.name, submitter.value);
    startTransition(() => submit(fd));
  }

  const input = (name: string) => ({ id: name, name, 'aria-invalid': errors[name] ? true : undefined, 'aria-describedby': errors[name] ? `${name}-error` : undefined, className: FIELD });
  const fundSelect = (name: 'fromFund' | 'toFund' | 'chargeFund', blank: string) => (
    <select {...input(name)} defaultValue={initial[name] ?? ''} onChange={(e) => setFunds((f) => ({ ...f, [name]: e.target.value }))}>
      <option value="">{blank}</option>
      {options.funds.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
    </select>
  );

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      {/* AKSYON Fund classification is set on the tracker; keep it through edits here */}
      <input type="hidden" name="classification" value={initial.classification ?? ''} />
      <input type="hidden" name="subclassification" value={initial.subclassification ?? ''} />

      <fieldset className="grid gap-3 rounded-lg border border-line bg-surface p-4 sm:grid-cols-3">
        <legend className="px-1 text-sm font-medium">What happened</legend>
        <Field label="Type" name="type" error={errors.type} hint={TYPE_RULE[type]?.hint} className="sm:col-span-3">
          <select {...input('type')} defaultValue={type} onChange={(e) => setType(e.target.value as TxnType)}>
            {TXN_TYPES.map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}
          </select>
        </Field>
        <Field label="Date" name="date" error={errors.date}>
          <input {...input('date')} type="date" defaultValue={initial.date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Field
          label="Liquidation month"
          name="month"
          error={errors.month}
          hint={
            options.lockedMonths.includes(monthOf(date))
              ? `${monthOf(date)} has been reported and is locked — blank reports this in ${liquidationMonthFor(date, options.lockedMonths)}.`
              : 'The month it is reported in. Blank = the date’s month.'
          }
        >
          <input {...input('month')} type="month" defaultValue={initial.month} />
        </Field>
        <Field label="ADA / ADL" name="authorityRef" error={errors.authorityRef}>
          <select {...input('authorityRef')} defaultValue={initial.authorityRef ?? ''}>
            <option value="">None</option>
            {(['ADL', 'ADA'] as const).map((t) => (
              <optgroup key={t} label={t}>
                {options.authorities.filter((a) => a.type === t).map((a) => (
                  <option key={a.ref} value={a.ref}>{a.ref} · {a.fund}{a.status === 'OPEN' ? '' : ' (closed)'}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
      </fieldset>

      <fieldset className="grid gap-3 rounded-lg border border-line bg-surface p-4 sm:grid-cols-2">
        <legend className="px-1 text-sm font-medium">From → to</legend>
        <Field label="From account" name="fromAccount" error={errors.fromAccount}>
          <select {...input('fromAccount')} defaultValue={fromAccount} onChange={(e) => setFromAccount(e.target.value)}>
            {options.accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </Field>
        <Field label="From sub-account" name="fromFund" error={errors.fromFund}>{fundSelect('fromFund', fromAccount === 'EXTERNAL' ? 'None (outside)' : 'Choose…')}</Field>
        <Field label="To account" name="toAccount" error={errors.toAccount}>
          <select {...input('toAccount')} defaultValue={toAccount} onChange={(e) => setToAccount(e.target.value)}>
            {options.accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </Field>
        <Field label="To sub-account" name="toFund" error={errors.toFund}>{fundSelect('toFund', toAccount === 'EXTERNAL' ? 'None (outside)' : 'Choose…')}</Field>
        <Field label="Charged to" name="chargeFund" error={errors.chargeFund} hint="Only when the sub-account charged differs from the one paying (payments straight from the VF Collection Fund, posted on VF-POOL)." className="sm:col-span-2">
          {fundSelect('chargeFund', 'Same as above')}
        </Field>
      </fieldset>

      <fieldset className="grid gap-3 rounded-lg border border-line bg-surface p-4 sm:grid-cols-3">
        <legend className="px-1 text-sm font-medium">Amount</legend>
        <Field label="Currency" name="currency" error={errors.currency}>
          <select {...input('currency')} defaultValue={currency} onChange={(e) => setCurrency(e.target.value)}>
            <option value="LOCAL">{cur}</option>
            <option value="USD">USD</option>
          </select>
        </Field>
        <Field label={`Amount (${currency === 'LOCAL' ? cur : currency})`} name="amount" error={errors.amount} hint={usdPreview}>
          <input {...input('amount')} inputMode="decimal" defaultValue={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className={`${FIELD} tabular`} />
        </Field>
        <Field label={needsRate ? `FX rate (${cur} per 1 USD)` : 'FX rate (optional)'} name="fxRate" error={errors.fxRate} hint={needsRate ? 'The rate actually obtained.' : undefined}>
          <input {...input('fxRate')} inputMode="decimal" defaultValue={fxRate} onChange={(e) => setFxRate(e.target.value)} placeholder="1.2800" className={`${FIELD} tabular`} />
        </Field>
      </fieldset>

      <fieldset className="grid gap-3 rounded-lg border border-line bg-surface p-4 sm:grid-cols-2">
        <legend className="px-1 text-sm font-medium">Details</legend>
        <Field label={afFund ? 'AF column' : 'Category (UACS)'} name="uacsId" error={errors.uacsId} hint="Type a few letters to search. Clear the box for none.">
          <SearchSelect
            // a different sub-account offers a different list: start the box again rather than keep a code from the other one
            key={afFund ? 'af' : 'uacs'}
            id="uacsId"
            name="uacsId"
            options={uacsOptions}
            defaultValue={uacsOptions.some((o) => o.value === initial.uacsId) ? initial.uacsId : ''}
            invalid={!!errors.uacsId}
            describedBy={errors.uacsId ? 'uacsId-error' : undefined}
          />
        </Field>
        <Field label="OR no." name="orNo" error={errors.orNo}>
          <input {...input('orNo')} defaultValue={initial.orNo} />
        </Field>
        <Field label="Payee" name="payee" error={errors.payee}>
          <input {...input('payee')} defaultValue={initial.payee} />
        </Field>
        <Field label="OFW beneficiary" name="ofwBeneficiary" error={errors.ofwBeneficiary}>
          <input {...input('ofwBeneficiary')} defaultValue={initial.ofwBeneficiary} />
        </Field>
        <Field label="Particulars" name="particulars" error={errors.particulars} className="sm:col-span-2">
          <textarea {...input('particulars')} rows={2} defaultValue={initial.particulars} />
        </Field>
        <Field label="Bank statement line" name="stmtLineId" error={errors.stmtLineId} hint="Lines on this entry’s accounts that are not fully posted yet." className="sm:col-span-2">
          <select {...input('stmtLineId')} defaultValue={initial.stmtLineId ?? ''}>
            <option value="">None</option>
            {lines.map((l) => <option key={l.id} value={l.id}>{l.date} · {l.account} · {formatCents(l.amount)} · {l.description.slice(0, 50)}</option>)}
          </select>
        </Field>
        <Field label="Document ref" name="docRef" error={errors.docRef}>
          <input {...input('docRef')} defaultValue={initial.docRef} />
        </Field>
        <Field label="WFP program" name="programId" error={errors.programId}>
          <select {...input('programId')} defaultValue={initial.programId ?? ''}>
            <option value="">None</option>
            {options.programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            {initial.programId && !options.programs.some((p) => p.id === initial.programId) && <option value={initial.programId}>{initial.programId}</option>}
          </select>
        </Field>
        <Field label="Paid personally by" name="payor" error={errors.payor}>
          <select {...input('payor')} defaultValue={initial.payor ?? ''}>
            <option value="">No one (office cash)</option>
            {options.payors.map((n) => <option key={n} value={n}>{n}</option>)}
            {initial.payor && !options.payors.includes(initial.payor) && <option value={initial.payor}>{initial.payor}</option>}
          </select>
        </Field>
        <Field label="Paid back to them?" name="paid" error={errors.paid}>
          <select {...input('paid')} defaultValue={initial.paid === false ? 'false' : 'true'}>
            <option value="true">Yes, or not owed</option>
            <option value="false">No, still owed</option>
          </select>
        </Field>
        <Field label="Notes" name="notes" error={errors.notes} className="sm:col-span-2">
          <textarea {...input('notes')} rows={2} defaultValue={initial.notes} />
        </Field>
      </fieldset>

      {reasonRequired && (
        <Field label="Reason for the change (kept in the history)" name="reason" error={errors.reason} className="rounded-lg border border-line bg-surface p-4">
          <textarea {...input('reason')} rows={2} required />
        </Field>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {mode === 'edit' && <button type="submit" disabled={pending} className={PRIMARY}>{pending ? 'Saving…' : 'Save changes'}</button>}
        {mode === 'new' && isAdmin && (
          <>
            <button type="submit" name="intent" value="post" disabled={pending} className={PRIMARY}>{pending ? 'Saving…' : 'Post to the books'}</button>
            <button type="submit" name="intent" value="draft" disabled={pending} className={BUTTON}>Save as draft</button>
          </>
        )}
        {mode === 'new' && !isAdmin && (
          <button type="submit" name="intent" value="draft" disabled={pending} className={PRIMARY}>{pending ? 'Sending…' : 'Submit for approval'}</button>
        )}
        <Link href={cancelHref} className="px-2 text-sm text-ink-2 underline hover:text-ink">Cancel</Link>
      </div>
      {!isAdmin && mode === 'new' && <p className="text-xs text-muted">An Admin approves it before it counts in balances and reports.</p>}
      <FormMessage state={state} />
    </form>
  );
}
