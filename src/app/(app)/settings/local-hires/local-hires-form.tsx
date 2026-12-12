'use client';

import { useActionState } from 'react';
import { FormMessage, PRIMARY } from '@/components/form-message';
import { FIELD } from '@/components/ledger';
import { saveLocalHiresAction } from '../../sub-accounts/actions';

const HEADINGS = 'NAME,STATUS,CLASSIFICATION,HOUSING ALLOWANCE,MEDICAL ALLOWANCE,BASIC SALARY,TOTAL SERVICE FEE,LEAVING MONTH';

export function LocalHiresForm({ sheet }: { sheet: string }) {
  const [state, action, pending] = useActionState(saveLocalHiresAction, undefined);
  return (
    <form action={action} className="space-y-3">
      <label htmlFor="sheet" className="block text-xs text-ink-2">Payslip sheet</label>
      {/* keyed on the saved text so the box shows the list as stored once a save goes through */}
      <textarea id="sheet" name="sheet" key={sheet} rows={14} defaultValue={sheet} placeholder={HEADINGS} spellCheck={false} wrap="off" className={`${FIELD} font-mono text-xs`} />
      <p className="text-xs text-muted">
        Status is ACTIVE or INACTIVE; classification is LH-REG or LH-ATN. The total service fee is checked against housing + medical + basic.
        Leaving month is optional: a year and month like 2026-07, the last month the person is counted for.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={PRIMARY}>{pending ? 'Saving…' : 'Save list'}</button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
