'use client';

import { useActionState, useOptimistic } from 'react';
import { setPaidAction } from './actions';

/**
 * The "paid" tick on a tracker row. A form with a checkbox-styled button (not an <input type="checkbox">), so
 * React's reset after the save has nothing to untick; the tick changes at once while the save runs.
 */
export function PaidToggle({ id, payor, paid, canChange }: { id: string; payor: string; paid: boolean; canChange: boolean }) {
  const [state, action, pending] = useActionState(setPaidAction, undefined);
  const [shownPaid, setShownPaid] = useOptimistic(paid);
  if (!payor) return <span className="text-muted">—</span>;
  if (!canChange) return <span>{paid ? <><span aria-hidden className="text-good">✓</span> Paid</> : 'Owed'}</span>;

  return (
    <form
      className="inline-flex items-center gap-1.5"
      action={(fd: FormData) => {
        setShownPaid(fd.get('paid') === 'true');
        action(fd);
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="paid" value={shownPaid ? 'false' : 'true'} />
      <button
        type="submit"
        role="checkbox"
        aria-checked={shownPaid}
        aria-label={`Paid back to ${payor}`}
        disabled={pending}
        className={`flex h-4 w-4 items-center justify-center rounded-sm border text-[11px] leading-none ${shownPaid ? 'border-brand-ink bg-brand text-on-brand' : 'border-axis bg-surface'} disabled:opacity-60`}
      >
        {shownPaid ? '✓' : ''}
      </button>
      {state?.error && <span role="alert" className="text-xs"><span aria-hidden className="text-critical">⚠</span> {state.error}</span>}
    </form>
  );
}
