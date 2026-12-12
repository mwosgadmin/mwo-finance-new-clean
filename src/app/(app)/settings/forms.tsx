'use client';

import { useActionState, useState } from 'react';
import { BUTTON, FormMessage, PRIMARY } from '@/components/form-message';
import { FIELD } from '@/components/ledger';
import type { AuthorityLineRow, AuthorityRow, BankAccountRow, FundRow } from '@/lib/db/settings';
import { BANK_KIND_LABEL, BANK_KINDS, FUND_CATEGORIES, FUND_CATEGORY_LABEL } from '@/lib/engine/types';
import {
  addAuthorityAction, addBankAccountAction, addFundAction, lineAction, monthLockAction, removeBankAccountAction, removeFundAction, saveAuthorityAction,
  saveBankAccountAction, saveFundAction, yearAction, type SettingsFormState,
} from './actions';

const SMALL = 'block w-full rounded-md border border-axis bg-surface px-2 py-1 text-sm text-ink';
/** The usual USD to PHP rate an authority is issued at; offered on the form, and anyone filling it may change it. */
const DEFAULT_PHP_FX = '55';
const amount = (cents: number) => (cents / 100).toFixed(2);
const useForm = (action: (s: SettingsFormState, f: FormData) => Promise<SettingsFormState>) => useActionState<SettingsFormState, FormData>(action, undefined);

// ---- bank accounts ----

const KIND_OPTIONS = BANK_KINDS.map((k) => [k, BANK_KIND_LABEL[k]] as const);

/** Asks before deleting; the server refuses anyway while anything still uses it. */
function DeleteForm({ id, what, action }: { id: string; what: string; action: (s: SettingsFormState, f: FormData) => Promise<SettingsFormState> }) {
  const [state, run, pending] = useForm(action);
  return (
    <form
      action={run}
      onSubmit={(e) => { if (!window.confirm(`Delete ${what}? This cannot be undone.`)) e.preventDefault(); }}
      className="inline"
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className="rounded-md px-2 py-1 text-xs text-critical hover:bg-critical/10 disabled:opacity-50">
        {pending ? 'Deleting…' : 'Delete'}
      </button>
      <FormMessage state={state} />
    </form>
  );
}

/** A bank account: name, number and what it is for, or delete it. Cash on hand: its name only. */
export function AccountRow({ account, currency }: { account: BankAccountRow; currency: string }) {
  const [state, action, pending] = useForm(saveBankAccountAction);
  const cash = account.kind === 'CASH';
  return (
    <tr className="border-b border-line align-top last:border-0">
      <td className="px-3 py-2.5 font-mono text-xs whitespace-nowrap">{account.id}</td>
      <td className="px-3 py-2">
        <form action={action} className="grid items-start gap-2 sm:grid-cols-[2fr_1.2fr_1.2fr_auto]">
          <input type="hidden" name="id" value={account.id} />
          <input name="name" defaultValue={account.name} aria-label={`Name of ${account.id}`} maxLength={120} className={SMALL} />
          <input name="accountNo" defaultValue={account.accountNo} placeholder={cash ? '' : 'Account no.'} aria-label={`Account number of ${account.id}`} maxLength={60} className={SMALL} />
          {cash ? (
            <span className="px-2 py-1 text-xs text-ink-2">Cash on hand · {account.id === 'COH-LOCAL' ? currency : 'USD'}</span>
          ) : (
            <select name="kind" defaultValue={account.kind} aria-label={`What ${account.id} is for`} className={SMALL}>
              {KIND_OPTIONS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          )}
          <button type="submit" disabled={pending} className={BUTTON}>{pending ? 'Saving…' : 'Save'}</button>
        </form>
        <FormMessage state={state} />
      </td>
      <td className="px-3 py-2 text-right">
        {!cash && <DeleteForm id={account.id} what={`${account.id} (${account.name})`} action={removeBankAccountAction} />}
      </td>
    </tr>
  );
}

export function AddAccountForm() {
  const [state, action, pending] = useForm(addBankAccountAction);
  return (
    <form action={action} className="space-y-2 rounded-lg border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold">Add a bank account</h2>
      <div className="grid items-center gap-2 lg:grid-cols-[1fr_2fr_1.2fr_1.2fr_auto]">
        <input name="id" placeholder="Code, e.g. PNB-1615" aria-label="Code" required maxLength={20} className={`${SMALL} font-mono uppercase`} />
        <input name="name" placeholder="Name, e.g. MOOE (Regular Fund)" aria-label="Name" required maxLength={120} className={SMALL} />
        <input name="accountNo" placeholder="Account no." aria-label="Account number" maxLength={60} className={SMALL} />
        <select name="kind" defaultValue="REGULAR" aria-label="What the account is for" className={SMALL}>
          {KIND_OPTIONS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <button type="submit" disabled={pending} className={PRIMARY}>{pending ? 'Adding…' : 'Add'}</button>
      </div>
      <p className="text-xs text-muted">
        The code is how every entry and statement line names the account, and cannot be changed later. Regular Fund: ADAs are
        remitted into it. VF Collection Fund: collections land in it and ADLs are drawn on it.
      </p>
      <FormMessage state={state} />
    </form>
  );
}

// ---- sub-accounts ----

const CATEGORY_OPTIONS = FUND_CATEGORIES.filter((c) => c !== 'SYSTEM').map((c) => [c, FUND_CATEGORY_LABEL[c]] as const);

function FundFields({ fund, accounts }: { fund?: FundRow; accounts: BankAccountRow[] }) {
  const system = fund?.category === 'SYSTEM';
  const banks = accounts.filter((a) => a.kind !== 'CASH');
  return (
    <>
      <input name="name" defaultValue={fund?.name} placeholder="Name" aria-label="Name" required maxLength={120} className={SMALL} />
      {system ? (
        <span className="px-2 py-1 text-xs text-ink-2">Built-in</span>
      ) : (
        <select name="category" defaultValue={fund?.category || 'MOOE'} aria-label="Category" className={SMALL}>
          {CATEGORY_OPTIONS.map(([c, label]) => <option key={c} value={c}>{label}</option>)}
        </select>
      )}
      <input name="station" defaultValue={fund?.station} placeholder="Station" aria-label="Station" maxLength={40} className={SMALL} />
      {system ? (
        <span />
      ) : (
        <select name="defaultAuthorityType" defaultValue={fund?.defaultAuthorityType ?? 'ADL'} aria-label="Usual authority" className={SMALL}>
          <option value="ADA">ADA</option>
          <option value="ADL">ADL</option>
        </select>
      )}
      <select name="homeAccount" defaultValue={fund?.homeAccount ?? ''} aria-label="Home account" className={SMALL}>
        <option value="">—</option>
        {banks.map((a) => <option key={a.id} value={a.id}>{a.id}</option>)}
      </select>
    </>
  );
}

export function FundRowForm({ fund, accounts }: { fund: FundRow; accounts: BankAccountRow[] }) {
  const [state, action, pending] = useForm(saveFundAction);
  const system = fund.category === 'SYSTEM';
  return (
    <tr className={`border-b border-line align-top last:border-0 ${fund.active ? '' : 'text-muted'}`}>
      <td className="px-3 py-2.5 font-mono text-xs whitespace-nowrap">{fund.id}</td>
      <td className="px-3 py-2">
        <form action={action} className="grid items-center gap-2 lg:grid-cols-[2fr_1.2fr_1fr_0.7fr_1fr_auto_auto]">
          <input type="hidden" name="id" value={fund.id} />
          <FundFields fund={fund} accounts={accounts} />
          {system ? <span /> : (
            <label className="flex items-center gap-1.5 text-xs whitespace-nowrap">
              <input type="checkbox" name="active" defaultChecked={fund.active} className="h-4 w-4" /> Active
            </label>
          )}
          <button type="submit" disabled={pending} className={BUTTON}>{pending ? 'Saving…' : 'Save'}</button>
        </form>
        <FormMessage state={state} />
      </td>
      <td className="px-3 py-2 text-right">
        {!system && <DeleteForm id={fund.id} what={`${fund.id} (${fund.name})`} action={removeFundAction} />}
      </td>
    </tr>
  );
}

export function AddFundForm({ accounts }: { accounts: BankAccountRow[] }) {
  const [state, action, pending] = useForm(addFundAction);
  return (
    <form action={action} className="space-y-2 rounded-lg border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold">Add a sub-account</h2>
      <div className="grid items-center gap-2 lg:grid-cols-[1fr_2fr_1.2fr_1fr_0.7fr_1fr_auto]">
        <input name="id" placeholder="Code, e.g. MOOE-2" aria-label="Code" required maxLength={20} className={`${SMALL} font-mono uppercase`} />
        <FundFields accounts={accounts} />
        <button type="submit" disabled={pending} className={PRIMARY}>{pending ? 'Adding…' : 'Add'}</button>
      </div>
      <p className="text-xs text-muted">
        The code is used on every ledger row and cannot be changed later. The category decides the reports and the page:
        MOOE and AKSYON Fund get a CDRec and a CDReg; local hire and other sub-accounts a CDRec only.
      </p>
      <FormMessage state={state} />
    </form>
  );
}

// ---- ADAs and ADLs ----

function AuthorityFields({ authority, accounts }: { authority?: AuthorityRow; accounts: BankAccountRow[] }) {
  // an ADA is remitted into a Regular Fund account, an ADL drawn on a VF Collection Fund account (rulebook §2)
  const banks = accounts.filter((a) => a.kind === 'REGULAR' || a.kind === 'VF');
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label className="block text-xs text-ink-2">Document no.<input name="docNo" defaultValue={authority?.docNo} maxLength={60} className={FIELD} /></label>
      <label className="block text-xs text-ink-2">Date issued<input name="dateIssued" type="date" defaultValue={authority?.dateIssued} className={FIELD} /></label>
      <label className="block text-xs text-ink-2">Date received<input name="dateReceived" type="date" defaultValue={authority?.dateReceived} className={FIELD} /></label>
      <label className="block text-xs text-ink-2">
        Bank account
        <select name="bankAccount" defaultValue={authority?.bankAccount ?? ''} className={FIELD}>
          <option value="">—</option>
          {banks.map((a) => <option key={a.id} value={a.id}>{a.id} · {a.name} ({BANK_KIND_LABEL[a.kind as keyof typeof BANK_KIND_LABEL]})</option>)}
        </select>
      </label>
      <label className="block text-xs text-ink-2">Authorized amount (USD)<input name="authorized" inputMode="decimal" required defaultValue={authority ? amount(authority.authorized) : ''} className={`${FIELD} tabular`} /></label>
      {/* the rate the authority was issued at, for reporting home in pesos; 55 is the usual one, change it freely */}
      <label className="block text-xs text-ink-2">
        PHP rate (PHP per 1 USD)
        <input name="phpFx" inputMode="decimal" defaultValue={authority ? (authority.phpFx ?? '') : DEFAULT_PHP_FX} className={`${FIELD} tabular`} />
      </label>
      <label className="block text-xs text-ink-2">
        Status
        <select name="status" defaultValue={authority?.status ?? 'OPEN'} className={FIELD}>
          <option value="OPEN">Open</option>
          <option value="CLOSED">Closed</option>
          <option value="SUPERSEDED">Superseded</option>
        </select>
      </label>
      <label className="block text-xs text-ink-2 sm:col-span-2 lg:col-span-3">Purpose<input name="purpose" defaultValue={authority?.purpose} maxLength={200} className={FIELD} /></label>
    </div>
  );
}

/**
 * ADA only: what the bank actually credited, and who absorbs the shortfall. The remitting and receiving banks take
 * their cut at source, so it never shows on the statement as a charge — fill this in and the remittance and its
 * variance are posted for you.
 */
function RemittedFields({ funds, authority }: { funds: FundRow[]; authority?: AuthorityRow }) {
  return (
    <fieldset className="grid gap-3 rounded-md border border-line p-3 sm:grid-cols-2">
      <legend className="px-1 text-xs text-ink-2">Remittance {authority ? "— what was received; editing it here does not touch the Ledger" : "(optional) — leave blank to record it in the Ledger yourself"}</legend>
      <label className="block text-xs text-ink-2">
        Amount actually received (USD)
        <input name="remitted" inputMode="decimal" defaultValue={authority && authority.remitted ? amount(authority.remitted) : ""} className={`${FIELD} tabular`} />
        <span className="mt-1 block text-[11px] text-muted">What the Regular Fund account was credited. Blank, or the same as the amount ordered, means nothing was netted off.</span>
      </label>
      <label className="block text-xs text-ink-2">
        Charge the difference to
        <select name="varianceFund" defaultValue={authority?.varianceFund || funds.find((f) => f.category === 'MOOE' && f.active)?.id || ''} className={FIELD}>
          {funds.filter((f) => f.active).map((f) => <option key={f.id} value={f.id}>{f.id} · {f.name}</option>)}
        </select>
        <span className="mt-1 block text-[11px] text-muted">MOOE usually absorbs these.</span>
      </label>
      <p className="text-[11px] text-muted sm:col-span-2">
        {authority
          ? 'Kept on the authority for reference. The remittance and its variance are only posted when the authority is first added — correct them in the Ledger.'
          : 'Filling this in posts two entries dated the date received: the remittance at the amount ordered, into the bank account above (else the first Regular Fund account) under the first line’s sub-account, and the shortfall as a remittance variance. Needs the date received and a first line.'}
      </p>
    </fieldset>
  );
}

export function NewAuthorityForm({ accounts, funds, booksYear }: { accounts: BankAccountRow[]; funds: FundRow[]; booksYear: number }) {
  const [state, action, pending] = useForm(addAuthorityAction);
  const [ref, setRef] = useState('');
  const isAda = ref.trim().toUpperCase().startsWith('ADA-');
  return (
    <form action={action} className="space-y-4 rounded-lg border border-line bg-surface p-4">
      <label className="block max-w-sm text-xs text-ink-2">
        Reference
        <input name="ref" required placeholder="ADA-1234 or ADL-2026-09-101" maxLength={40} onChange={(e) => setRef(e.target.value)} className={`${FIELD} font-mono uppercase`} />
        <span className="mt-1 block text-[11px] text-muted">Starts with ADA- or ADL-; it cannot be changed later.</span>
      </label>
      <AuthorityFields accounts={accounts} />
      {isAda && <RemittedFields funds={funds} />}
      <fieldset className="grid gap-3 rounded-md border border-line p-3 sm:grid-cols-3">
        <legend className="px-1 text-xs text-ink-2">First line (optional) — how much of it goes to which sub-account</legend>
        <label className="block text-xs text-ink-2">
          Sub-account
          <select name="fund" defaultValue="" className={FIELD}>
            <option value="">—</option>
            {funds.filter((f) => f.active).map((f) => <option key={f.id} value={f.id}>{f.id} · {f.name}</option>)}
          </select>
        </label>
        <label className="block text-xs text-ink-2">Amount (USD)<input name="amount" inputMode="decimal" className={`${FIELD} tabular`} /></label>
        <label className="block text-xs text-ink-2">Applies to year<input name="appliesCy" inputMode="numeric" defaultValue={booksYear} className={`${FIELD} tabular`} /></label>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={PRIMARY}>{pending ? 'Adding…' : 'Add authority'}</button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function EditAuthorityForm({ authority, accounts, funds }: { authority: AuthorityRow; accounts: BankAccountRow[]; funds: FundRow[] }) {
  const [state, action, pending] = useForm(saveAuthorityAction);
  return (
    <form action={action} className="space-y-4 rounded-lg border border-line bg-surface p-4">
      <input type="hidden" name="ref" value={authority.ref} />
      <AuthorityFields authority={authority} accounts={accounts} />
      {authority.type === 'ADA' && <RemittedFields funds={funds} authority={authority} />}
      <label className="block text-xs text-ink-2">
        Why are you changing it?
        <input name="reason" required maxLength={300} placeholder="Kept in the history" className={FIELD} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={PRIMARY}>{pending ? 'Saving…' : 'Save authority'}</button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function LineRow({ line, funds }: { line: AuthorityLineRow; funds: FundRow[] }) {
  const [state, action, pending] = useForm(lineAction);
  return (
    <tr className="border-b border-line align-top last:border-0">
      <td className="px-3 py-2.5 font-mono text-xs">{line.id}</td>
      <td className="px-3 py-2" colSpan={4}>
        <form action={action} className="grid items-center gap-2 md:grid-cols-[1.5fr_1fr_0.6fr_1.6fr_auto_auto]">
          <input type="hidden" name="ref" value={line.ref} />
          <input type="hidden" name="lineId" value={line.id} />
          <select name="fund" defaultValue={line.fund} aria-label="Sub-account" className={SMALL}>
            {funds.map((f) => <option key={f.id} value={f.id}>{f.id}</option>)}
          </select>
          <input name="amount" inputMode="decimal" defaultValue={amount(line.amount)} aria-label="Amount" className={`${SMALL} tabular text-right`} />
          <input name="appliesCy" inputMode="numeric" defaultValue={line.appliesCy} aria-label="Applies to year" className={`${SMALL} tabular`} />
          <input name="reason" placeholder="Reason for the change" aria-label="Reason" maxLength={300} className={SMALL} />
          <button type="submit" name="intent" value="save" disabled={pending} className={BUTTON}>Save</button>
          <button type="submit" name="intent" value="remove" disabled={pending} className={`${BUTTON} text-critical`}>Remove</button>
        </form>
        <FormMessage state={state} />
      </td>
    </tr>
  );
}

export function AddLineForm({ refId, funds, booksYear }: { refId: string; funds: FundRow[]; booksYear: number }) {
  const [state, action, pending] = useForm(lineAction);
  return (
    <form action={action} className="space-y-2 border-t border-line p-3">
      <input type="hidden" name="ref" value={refId} />
      <input type="hidden" name="intent" value="add" />
      <div className="grid items-center gap-2 md:grid-cols-[1.5fr_1fr_0.6fr_1.6fr_auto]">
        <select name="fund" defaultValue="" aria-label="Sub-account" className={SMALL}>
          <option value="">Sub-account…</option>
          {funds.filter((f) => f.active).map((f) => <option key={f.id} value={f.id}>{f.id}</option>)}
        </select>
        <input name="amount" inputMode="decimal" placeholder="Amount (USD)" aria-label="Amount" className={`${SMALL} tabular text-right`} />
        <input name="appliesCy" inputMode="numeric" defaultValue={booksYear} aria-label="Applies to year" className={`${SMALL} tabular`} />
        <input name="reason" placeholder="Reason for the new line" aria-label="Reason" maxLength={300} className={SMALL} />
        <button type="submit" disabled={pending} className={PRIMARY}>{pending ? 'Adding…' : 'Add line'}</button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

// ---- books years ----

export function YearForm({ year, status }: { year: number; status: 'OPEN' | 'CLOSED' }) {
  const [state, action, pending] = useForm(yearAction);
  const closing = status === 'OPEN';
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="year" value={year} />
      <input type="hidden" name="intent" value={closing ? 'close' : 'reopen'} />
      <div className="flex flex-wrap items-center gap-2">
        {closing && (
          <label className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" name="backupSaved" className="h-4 w-4" /> I downloaded a backup today
          </label>
        )}
        <input name="confirmYear" inputMode="numeric" placeholder={`Type ${year}`} aria-label={`Type ${year} to confirm`} maxLength={4} className={`${SMALL} w-24 tabular`} />
        <input name="reason" placeholder={closing ? 'Note (optional)' : 'Why reopen?'} aria-label="Reason" maxLength={300} className={`${SMALL} w-56`} />
        <button type="submit" disabled={pending} className={closing ? `${BUTTON} text-critical` : BUTTON}>
          {pending ? 'Saving…' : closing ? `Close ${year}` : `Reopen ${year}`}
        </button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

// ---- locked liquidation months ----

/**
 * Lock a liquidation month once it has been reported, or reopen it. Locking never stops a transaction being dated
 * in that month — only being reported in it (Labor Attaché, 12 Oct 2026).
 */
export function MonthLockForm({ month, status }: { month: string; status: 'LOCKED' | 'OPEN' }) {
  const [state, action, pending] = useForm(monthLockAction);
  const locking = status === 'OPEN';
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="month" value={month} />
      <input type="hidden" name="intent" value={locking ? 'lock' : 'unlock'} />
      <div className="flex flex-wrap items-center gap-2">
        <input name="reason" placeholder={locking ? 'Note, e.g. CDRec submitted' : 'Why reopen?'} aria-label="Reason" maxLength={300} className={`${SMALL} w-56`} />
        <button type="submit" disabled={pending} className={BUTTON}>
          {pending ? 'Saving…' : locking ? 'Lock' : 'Reopen'}
        </button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

/** Lock a month that has no entries yet (so it is not in the list below). */
export function LockAnyMonthForm({ defaultMonth }: { defaultMonth: string }) {
  const [state, action, pending] = useForm(monthLockAction);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="intent" value="lock" />
      <label className="text-xs text-ink-2">
        Month
        <input type="month" name="month" defaultValue={defaultMonth} className={FIELD} />
      </label>
      <input name="reason" placeholder="Note (optional)" aria-label="Reason" maxLength={300} className={`${SMALL} w-56`} />
      <button type="submit" disabled={pending} className={PRIMARY}>{pending ? 'Locking…' : 'Lock month'}</button>
      <div className="w-full"><FormMessage state={state} /></div>
    </form>
  );
}
