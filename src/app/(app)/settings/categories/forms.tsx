'use client';

import { useActionState } from 'react';
import { BUTTON, FormMessage, PRIMARY } from '@/components/form-message';
import type { ProgramRow, UacsRow } from '@/lib/db/settings';
import { programAction, uacsAction, type SettingsFormState } from '../actions';

const SMALL = 'block w-full rounded-md border border-axis bg-surface px-2 py-1 text-sm text-ink';
const useForm = (action: (s: SettingsFormState, f: FormData) => Promise<SettingsFormState>) => useActionState<SettingsFormState, FormData>(action, undefined);

/** Save and Delete share one form: the button pressed says which (intent). Delete asks first. */
function confirmDelete(e: React.FormEvent<HTMLFormElement>, name: string) {
  const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
  if (submitter?.value === 'delete' && !window.confirm(`Delete ${name}? This cannot be undone.`)) e.preventDefault();
}

const DELETE = 'rounded-md px-2 py-1 text-xs text-critical hover:bg-critical/10 disabled:opacity-50';

export function UacsRowForm({ row, fixed = false }: { row: UacsRow; fixed?: boolean }) {
  const [state, action, pending] = useForm(uacsAction);
  return (
    <tr className={`border-b border-line align-top last:border-0 ${row.active ? '' : 'text-muted'}`}>
      <td className="w-24 px-3 py-2.5 font-mono text-xs whitespace-nowrap">{row.id}</td>
      <td className="px-3 py-2" colSpan={2}>
        <form action={action} onSubmit={(e) => confirmDelete(e, row.name)} className="grid items-center gap-2 sm:grid-cols-[1fr_2.5fr_auto_auto_auto]">
          <input type="hidden" name="id" value={row.id} />
          {fixed ? <span /> : (
            <input name="code" defaultValue={row.code} placeholder="Object code" aria-label={`UACS code of ${row.name}`} inputMode="numeric" maxLength={20} className={`${SMALL} font-mono`} />
          )}
          <input name="name" defaultValue={row.name} aria-label={`Name of ${row.id}`} required maxLength={120} className={SMALL} />
          <span className="flex items-center gap-3 text-xs whitespace-nowrap">
            {row.cdregColumn && <span className="rounded bg-sunken px-1.5 text-ink-2">CDReg column</span>}
            <label className="flex items-center gap-1.5"><input type="checkbox" name="active" defaultChecked={row.active} className="h-4 w-4" /> Active</label>
          </span>
          <button type="submit" name="intent" value="save" disabled={pending} className={BUTTON}>{pending ? 'Saving…' : 'Save'}</button>
          {fixed || row.cdregColumn ? <span /> : <button type="submit" name="intent" value="delete" disabled={pending} className={DELETE}>Delete</button>}
        </form>
        <FormMessage state={state} />
      </td>
    </tr>
  );
}

export function AddUacsForm() {
  const [state, action, pending] = useForm(uacsAction);
  return (
    <form action={action} className="space-y-2 rounded-lg border border-line bg-surface p-3">
      <input type="hidden" name="intent" value="add" />
      <div className="grid items-center gap-2 sm:grid-cols-[1fr_2.5fr_auto]">
        <input name="code" placeholder="Object code, e.g. 5020502001" aria-label="UACS object code" inputMode="numeric" maxLength={20} className={`${SMALL} font-mono`} />
        <input name="name" placeholder="Name, e.g. Telephone Expenses - Mobile" aria-label="Name" required maxLength={120} className={SMALL} />
        <button type="submit" disabled={pending} className={PRIMARY}>{pending ? 'Adding…' : 'Add category'}</button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

export function ProgramRowForm({ row }: { row: ProgramRow }) {
  const [state, action, pending] = useForm(programAction);
  return (
    <tr className={`border-b border-line align-top last:border-0 ${row.active ? '' : 'text-muted'}`}>
      <td className="w-24 px-3 py-2.5 font-mono text-xs whitespace-nowrap">{row.id}</td>
      <td className="px-3 py-2">
        <form action={action} onSubmit={(e) => confirmDelete(e, row.name)} className="grid items-center gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
          <input type="hidden" name="id" value={row.id} />
          <input name="name" defaultValue={row.name} aria-label={`Name of ${row.id}`} required maxLength={120} className={SMALL} />
          <label className="flex items-center gap-1.5 text-xs whitespace-nowrap"><input type="checkbox" name="active" defaultChecked={row.active} className="h-4 w-4" /> Active</label>
          <button type="submit" name="intent" value="save" disabled={pending} className={BUTTON}>{pending ? 'Saving…' : 'Save'}</button>
          <button type="submit" name="intent" value="delete" disabled={pending} className={DELETE}>Delete</button>
        </form>
        <FormMessage state={state} />
      </td>
    </tr>
  );
}

export function AddProgramForm() {
  const [state, action, pending] = useForm(programAction);
  return (
    <form action={action} className="space-y-2 rounded-lg border border-line bg-surface p-3">
      <input type="hidden" name="intent" value="add" />
      <div className="grid items-center gap-2 sm:grid-cols-[1fr_auto]">
        <input name="name" placeholder="Program name" aria-label="Program name" required maxLength={120} className={SMALL} />
        <button type="submit" disabled={pending} className={PRIMARY}>{pending ? 'Adding…' : 'Add program'}</button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
