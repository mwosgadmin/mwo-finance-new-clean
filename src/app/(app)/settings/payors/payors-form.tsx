'use client';

import { useActionState } from 'react';
import { FormMessage, PRIMARY } from '@/components/form-message';
import { FIELD } from '@/components/ledger';
import { savePayorsAction } from '../../sub-accounts/actions';

export function PayorsForm({ names }: { names: string[] }) {
  const [state, action, pending] = useActionState(savePayorsAction, undefined);
  return (
    <form action={action} className="space-y-3">
      <label htmlFor="names" className="block text-xs text-ink-2">Names</label>
      <textarea id="names" name="names" rows={12} defaultValue={names.join('\n')} className={FIELD} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={PRIMARY}>{pending ? 'Saving…' : 'Save list'}</button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
