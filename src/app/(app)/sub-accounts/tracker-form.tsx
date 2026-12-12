'use client';

import { startTransition, useActionState, useRef, useState } from 'react';
import { BUTTON, Field, FormMessage, PRIMARY } from '@/components/form-message';
import { FIELD } from '@/components/ledger';
import { SearchSelect } from '@/components/search-select';
import { AF_CLASSIFICATIONS } from '@/lib/engine/afClassification';
import { formatCents } from '@/lib/engine/money';
import { rate } from '@/lib/format';
import { addTrackerEntryAction, type TrackerFormState } from './actions';

export type PayeeDefaults = Record<string, { uacsId: string; programId: string; classification: string; subclassification: string; payor: string }>;

export interface TrackerFormOptions {
  fund: string;
  kind: 'MOOE' | 'AF';
  authorityType: 'ADL' | 'ADA';
  today: string;
  /** the local currency's label (SGD, MYR …) */
  currency: string;
  isAdmin: boolean;
  uacs: { id: string; code: string; name: string }[];
  programs: { id: string; name: string }[];
  payors: string[];
  payees: string[];
  /** oldest received first; `undrawn` is what is still in the bank under it, in USD cents */
  authorities: { ref: string; open: boolean; undrawn: number }[];
  localLot: { rate: number; authorityRef: string; provisional: boolean } | null;
  /** from each payee's latest payment: picking that payee fills these in */
  payeeDefaults: PayeeDefaults;
}

export function TrackerForm(props: TrackerFormOptions) {
  const [state, submit, pending] = useActionState(addTrackerEntryAction, undefined);
  return (
    <div className="space-y-3">
      {/* a fresh, empty form after each saved line */}
      <TrackerFields key={state?.savedId ?? 'new'} {...props} state={state} pending={pending} submit={submit} />
      <FormMessage state={state} />
    </div>
  );
}

function TrackerFields({
  fund, kind, authorityType, today, currency: cur, isAdmin, uacs, programs, payors, payees, authorities, localLot, payeeDefaults, state, pending, submit,
}: TrackerFormOptions & {
  state: TrackerFormState;
  pending: boolean;
  submit: (fd: FormData) => void;
}) {
  const af = kind === 'AF';
  const [currency, setCurrency] = useState<'LOCAL' | 'USD'>('LOCAL');
  const ccy = (c: string) => (c === 'LOCAL' ? cur : c);
  const [debit, setDebit] = useState('');
  const [credit, setCredit] = useState('');
  const [payor, setPayor] = useState('');
  const [filledFrom, setFilledFrom] = useState('');
  // AF: the subclassification list follows the classification
  const [classification, setClassification] = useState('');
  const [subDefault, setSubDefault] = useState('');
  const lastIntent = useRef('draft');
  const [uacsId, setUacsId] = useState('');
  const programRef = useRef<HTMLSelectElement>(null);
  const classRef = useRef<HTMLSelectElement>(null);
  const subclassifications = AF_CLASSIFICATIONS.find((c) => c.id === classification)?.subclassifications ?? [];

  const pickPayee = (name: string) => {
    const d = payeeDefaults[name];
    if (!d) return setFilledFrom('');
    if (af) {
      if (classRef.current && d.classification) {
        classRef.current.value = d.classification;
        setClassification(d.classification);
        setSubDefault(d.subclassification);
      }
    } else {
      if (d.uacsId) setUacsId(d.uacsId);
      if (programRef.current) programRef.current.value = d.programId;
    }
    if (d.payor) setPayor(d.payor);
    setFilledFrom(name);
  };
  const errors = state?.savedId ? {} : state?.fieldErrors ?? {};
  const isDebit = Number(debit.replace(/,/g, '')) > 0;
  const isCredit = Number(credit.replace(/,/g, '')) > 0;

  function onSubmit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    const submitter = (ev.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (submitter?.name) fd.set(submitter.name, submitter.value);
    // confirming a split keeps the intent the first attempt used
    if (submitter?.name === 'confirmSplit') fd.set('intent', lastIntent.current);
    else lastIntent.current = submitter?.value ?? 'draft';
    startTransition(() => submit(fd));
  }
  const input = (name: string) => ({ id: `t-${name}`, name, 'aria-invalid': errors[name] ? true : undefined, className: FIELD });
  const field = (name: string) => ({ name: `t-${name}`, error: errors[name] });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="fund" value={fund} />
      <Field label="Date of transaction" {...field('date')}>
        <input {...input('date')} type="date" defaultValue={today} />
      </Field>
      <Field label="OR No." {...field('orNo')}>
        <input {...input('orNo')} />
      </Field>
      <Field
        label="Payee"
        {...field('payee')}
        hint={filledFrom
          ? `${af ? 'Classification' : 'Category, program'} and payor filled in from the last payment to ${filledFrom} — change any of them.`
          : 'Pick a previous payee or type a new one.'}
        className="sm:col-span-2"
      >
        <input {...input('payee')} list={`tracker-payees-${fund}`} autoComplete="off" onChange={(e) => pickPayee(e.target.value)} />
        <datalist id={`tracker-payees-${fund}`}>{payees.map((p) => <option key={p} value={p} />)}</datalist>
      </Field>

      {af ? (
        <>
          <Field label="Classification" {...field('classification')} className="sm:col-span-2">
            <select
              {...input('classification')}
              ref={classRef}
              defaultValue=""
              onChange={(e) => {
                setClassification(e.target.value);
                setSubDefault('');
              }}
            >
              <option value="">Choose…</option>
              {AF_CLASSIFICATIONS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          {subclassifications.length > 0 ? (
            <Field label="Subclassification" {...field('subclassification')} className="sm:col-span-2">
              <select key={`${classification}-${subDefault}`} {...input('subclassification')} defaultValue={subDefault}>
                <option value="">Choose…</option>
                {subclassifications.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
          ) : (
            <>
              <input type="hidden" name="subclassification" value="" />
              <p className="self-end pb-2 text-xs text-muted sm:col-span-2">{classification ? 'No subclassification for this classification.' : 'Choose the classification first.'}</p>
            </>
          )}
          <Field label="OFW beneficiary" {...field('ofwBeneficiary')} className="sm:col-span-2">
            <input {...input('ofwBeneficiary')} />
          </Field>
        </>
      ) : (
        <>
          <Field label="Category" {...field('uacsId')} className="sm:col-span-2">
            {/* the label only, no code; type a few letters instead of scrolling (3 Dec 2026) */}
            <SearchSelect
              id="t-uacsId"
              name="uacsId"
              options={uacs.map((u) => ({ value: u.id, label: u.name }))}
              value={uacsId}
              onChange={setUacsId}
              placeholder="Type to search the categories…"
              invalid={!!errors.uacsId}
            />
          </Field>
          <Field label="WFP Program" {...field('programId')} className="sm:col-span-2">
            <select {...input('programId')} ref={programRef} defaultValue="PROG-GA">
              <option value="">None</option>
              {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
        </>
      )}
      <Field label="Particulars" {...field('particulars')} className={af ? 'sm:col-span-2' : 'sm:col-span-2 lg:col-span-4'}>
        <textarea {...input('particulars')} rows={af ? 2 : 3} />
      </Field>

      <Field label={`Debit — cash received (${ccy(currency)})`} {...field('debit')}>
        <input {...input('debit')} inputMode="decimal" placeholder="0.00" value={debit} onChange={(e) => setDebit(e.target.value)} className={`${FIELD} tabular`} />
      </Field>
      <Field label={`Credit — payment (${ccy(currency)})`} {...field('credit')}>
        <input {...input('credit')} inputMode="decimal" placeholder="0.00" value={credit} onChange={(e) => setCredit(e.target.value)} className={`${FIELD} tabular`} />
      </Field>
      <div>
        <span id={`t-currency-label-${fund}`} className="block text-xs text-ink-2">Currency</span>
        <input type="hidden" name="currency" value={currency} />
        <div role="radiogroup" aria-labelledby={`t-currency-label-${fund}`} className="mt-1 inline-flex rounded-md border border-line p-0.5">
          {(['LOCAL', 'USD'] as const).map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={currency === c}
              onClick={() => setCurrency(c)}
              className={`rounded px-3 py-1 text-sm ${currency === c ? 'bg-brand font-semibold text-on-brand' : 'text-ink-2 hover:text-ink'}`}
            >
              {ccy(c)}
            </button>
          ))}
        </div>
        {errors.currency && <p className="mt-1 flex gap-1 text-xs"><span aria-hidden className="text-critical">⚠</span>{errors.currency}</p>}
      </div>
      <div className="space-y-2">
        <Field label="Payor" {...field('payor')}>
          <select {...input('payor')} value={payor} onChange={(e) => setPayor(e.target.value)} disabled={isDebit}>
            <option value="">Office cash (no one)</option>
            {payors.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </Field>
        <label className="flex items-center gap-2 text-sm">
          {/* unticked means still owed — only meaningful when someone paid personally */}
          <input type="hidden" name="paid" value={payor && !isDebit ? 'false' : 'true'} />
          <input type="checkbox" name="paid" value="true" disabled={!payor || isDebit} />
          Paid
        </label>
      </div>

      {isDebit && (
        <>
          <Field label={`${authorityType} the cash was withdrawn under`} {...field('authorityRef')} className="sm:col-span-2">
            <select {...input('authorityRef')} defaultValue="">
              <option value="">Choose…</option>
              {authorities.map((a) => <option key={a.ref} value={a.ref}>{a.ref}{a.open ? '' : ' (closed)'}{a.undrawn > 0 ? ` — ${formatCents(a.undrawn)} undrawn` : ''}</option>)}
            </select>
          </Field>
          <Field label={currency === 'LOCAL' ? `FX rate obtained (${cur} per 1 USD)` : 'FX rate (optional)'} {...field('fxRate')}>
            <input {...input('fxRate')} inputMode="decimal" placeholder="1.2800" className={`${FIELD} tabular`} />
          </Field>
        </>
      )}
      {isCredit && currency === 'LOCAL' && (
        <div className="rounded-md border border-line bg-sunken/60 px-3 py-2 text-xs text-ink-2 sm:col-span-2 lg:col-span-4">
          <p>
            <span className="font-medium text-ink">The rate is taken from the cash held on the date above</span> — the oldest {cur}
            still on hand that day, at the rate it was drawn at. A payment bigger than that cash spills into the next
            withdrawal, and you are shown the parts before anything is saved.
            {localLot?.provisional
              ? ` Nothing is on hand today, so ${rate(localLot.rate)} would stand only until the withdrawal that funds it is recorded.`
              : localLot
                ? ` Today that is ${rate(localLot.rate)} ${cur} per USD, from ${localLot.authorityRef || 'the last withdrawal'}.`
                : ''}
          </p>
          {/* kept for the rare receipt whose cash the office knows better than the books do */}
          <details className="mt-1" open={!!errors.fxRate}>
            <summary className="cursor-pointer">Use a different rate</summary>
            <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field
                label={`FX rate (${cur} per 1 USD)`}
                {...field('fxRate')}
                hint="Only when you know which cash paid this. A typed rate is used as it stands, and the payment is not split."
              >
                <input {...input('fxRate')} inputMode="decimal" placeholder={localLot ? rate(localLot.rate) : '1.2800'} className={`${FIELD} tabular`} />
              </Field>
            </div>
          </details>
        </div>
      )}

      {/* the payment is larger than the cash drawn under one authority: show how it would be split, then save on a click */}
      {state?.split && (
        <div className="space-y-2 rounded-lg border border-warn/40 bg-warn-soft/60 p-3 text-sm sm:col-span-2 lg:col-span-4">
          {state.split.parts.length > 1 && (
            <>
              <p className="font-medium">This payment is larger than the cash on hand under one {authorityType} on that date. It would be saved as {state.split.parts.length} rows, one receipt:</p>
              <ul className="space-y-0.5">
                {state.split.parts.map((p, i) => (
                  <li key={i} className="tabular">
                    {ccy(state.split!.currency)} {(p.amount / 100).toFixed(2)} on {p.authorityRef || 'no authority'}
                    {p.rate ? ` at ${p.rate.toFixed(4)}` : ''}
                    {p.ahead ? ' — ahead of the cash drawn by that date' : ''}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-ink-2">Reports show this as one line; the cash-on-hand summary shows which {authorityType} funded each part.</p>
            </>
          )}
          {/* a backdated payment can spend cash that a later COH reconciliation already converted */}
          {state.split.warnings.length > 0 && (
            <>
              <p className="font-medium">
                {state.split.parts.length === 1 && state.split.parts[0]
                  ? `Stamped ${ccy(state.split.currency)} ${(state.split.parts[0].amount / 100).toFixed(2)} on ${state.split.parts[0].authorityRef}${state.split.parts[0].rate ? ` at ${state.split.parts[0].rate.toFixed(4)}` : ''} — the cash on hand on that date. Check before saving:`
                  : 'Also check before saving:'}
              </p>
              <ul className="list-disc space-y-0.5 pl-5">
                {state.split.warnings.map((w) => <li key={w}>{w}</li>)}
              </ul>
            </>
          )}
          <button type="submit" name="confirmSplit" value="yes" disabled={pending} className={PRIMARY}>
            {pending ? 'Saving…' : state.split.parts.length > 1 ? `Confirm and save as ${state.split.parts.length} rows` : 'Save anyway'}
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-4">
        {isAdmin ? (
          <>
            <button type="submit" name="intent" value="draft" disabled={pending} className={BUTTON}>Save draft</button>
            <button type="submit" name="intent" value="post" disabled={pending} className={PRIMARY}>{pending ? 'Saving…' : 'Post & add another'}</button>
          </>
        ) : (
          <button type="submit" name="intent" value="draft" disabled={pending} className={PRIMARY}>{pending ? 'Saving…' : 'Save draft & add another'}</button>
        )}
      </div>
    </form>
  );
}
