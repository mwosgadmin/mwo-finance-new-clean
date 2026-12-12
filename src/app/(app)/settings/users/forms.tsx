'use client';

import { useActionState } from 'react';
import type { AppUser } from '@/lib/db/users';
import { addUserAction, changeAccessAction, type FormState } from './actions';

function Message({ state }: { state: FormState }) {
  if (!state) return null;
  return state.error
    ? <p role="alert" className="flex gap-1.5 text-xs"><span aria-hidden className="text-critical">⚠</span>{state.error}</p>
    : <p role="status" className="flex gap-1.5 text-xs"><span aria-hidden className="text-good">✓</span>{state.ok}</p>;
}

export function AddUserForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(addUserAction, undefined);
  return (
    <form action={action} className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <div className="text-sm font-medium">Add a user</div>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
        <label className="text-xs text-ink-2">
          Name
          <input name="name" required maxLength={120} className="mt-1 w-full rounded-md border border-line bg-page px-3 py-2 text-sm text-ink" />
        </label>
        <label className="text-xs text-ink-2">
          Email (the account they sign in with)
          <input name="email" type="email" required className="mt-1 w-full rounded-md border border-line bg-page px-3 py-2 text-sm text-ink" />
        </label>
        <label className="text-xs text-ink-2">
          Role
          <select name="role" defaultValue="STAFF" className="mt-1 block rounded-md border border-line bg-page px-3 py-2 text-sm text-ink">
            <option value="STAFF">Staff</option>
            <option value="ADMIN">Admin</option>
            <option value="VIEWER">Viewer</option>
            <option value="AUDITOR">Auditor</option>
          </select>
        </label>
        <button type="submit" disabled={pending} className="rounded-md bg-brand px-4 py-2 text-sm font-semibold text-on-brand shadow-sm hover:opacity-90 disabled:opacity-50">
          {pending ? 'Adding…' : 'Add user'}
        </button>
      </div>
      <Message state={state} />
    </form>
  );
}

export function UserRow({ user, isSelf }: { user: AppUser; isSelf: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(changeAccessAction, undefined);
  return (
    <tr className="border-b border-line align-top last:border-0">
      <td className="px-4 py-2.5">
        <div className={user.active ? '' : 'text-muted'}>{user.name || '—'}{isSelf && <span className="ml-1.5 text-xs text-muted">(you)</span>}</div>
        <div className="text-xs text-muted">{user.email}</div>
        <Message state={state} />
      </td>
      <td className="px-4 py-2.5">
        <form action={action} className="flex items-center gap-2">
          <input type="hidden" name="email" value={user.email} />
          <input type="hidden" name="intent" value="role" />
          <select name="role" defaultValue={user.role} disabled={!user.active || pending} aria-label={`Role of ${user.email}`} className="rounded-md border border-line bg-page px-2 py-1 text-sm">
            <option value="STAFF">Staff</option>
            <option value="ADMIN">Admin</option>
            <option value="VIEWER">Viewer</option>
            <option value="AUDITOR">Auditor</option>
          </select>
          <button type="submit" disabled={!user.active || pending} className="rounded-md border border-line px-2 py-1 text-xs hover:bg-page disabled:opacity-40">Save</button>
        </form>
      </td>
      <td className="px-4 py-2.5 text-sm">{user.active ? 'Can sign in' : <span className="text-muted">Removed</span>}</td>
      <td className="px-4 py-2.5 text-right">
        <form action={action}>
          <input type="hidden" name="email" value={user.email} />
          <input type="hidden" name="intent" value={user.active ? 'deactivate' : 'reactivate'} />
          <button type="submit" disabled={pending} className="rounded-md border border-line px-2 py-1 text-xs hover:bg-page disabled:opacity-40">
            {user.active ? 'Remove access' : 'Restore access'}
          </button>
        </form>
      </td>
    </tr>
  );
}
