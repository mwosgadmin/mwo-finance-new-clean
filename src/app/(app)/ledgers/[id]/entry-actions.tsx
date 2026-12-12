'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { APPROVE, BUTTON, FormMessage, PRIMARY } from '@/components/form-message';
import { FIELD } from '@/components/ledger';
import type { EntryPermissions } from '@/lib/dal/entries';
import { approveEntryAction, voidEntryAction } from '../actions';

export function EntryActions({ id, permissions }: { id: string; permissions: EntryPermissions }) {
  const [approveState, approve, approving] = useActionState(approveEntryAction, undefined);
  const [voidState, voidIt, voiding] = useActionState(voidEntryAction, undefined);
  const [confirmVoid, setConfirmVoid] = useState(false);
  const { canApprove, canEdit, canVoid, reasonRequired } = permissions;
  if (!canApprove && !canEdit && !canVoid) return <FormMessage state={approveState ?? voidState} />;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {canApprove && (
          <form action={approve}>
            <input type="hidden" name="id" value={id} />
            <button type="submit" disabled={approving} className={APPROVE}>{approving ? 'Posting…' : 'Approve and post'}</button>
          </form>
        )}
        {canEdit && <Link href={`/ledgers/${encodeURIComponent(id)}/edit`} className={BUTTON}>Edit</Link>}
        {canVoid && !confirmVoid && <button type="button" onClick={() => setConfirmVoid(true)} className={BUTTON}>Void…</button>}
      </div>
      {canVoid && confirmVoid && (
        <form action={voidIt} className="space-y-2 rounded-lg border border-line bg-surface p-3">
          <input type="hidden" name="id" value={id} />
          <label htmlFor="void-reason" className="block text-xs text-ink-2">
            {reasonRequired ? 'Why is this posted entry being voided? (kept in the history)' : 'Reason (optional)'}
          </label>
          <textarea id="void-reason" name="reason" rows={2} required={reasonRequired} className={FIELD} />
          <div className="flex gap-2">
            <button type="submit" disabled={voiding} className={PRIMARY}>{voiding ? 'Voiding…' : 'Void this entry'}</button>
            <button type="button" onClick={() => setConfirmVoid(false)} className={BUTTON}>Keep it</button>
          </div>
        </form>
      )}
      <FormMessage state={voidState ?? approveState} />
    </div>
  );
}
