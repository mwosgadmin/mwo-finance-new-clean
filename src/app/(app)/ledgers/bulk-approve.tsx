'use client';

import { useActionState, useEffect, useState } from 'react';
import { APPROVE, FormMessage } from '@/components/form-message';
import { formatCents } from '@/lib/engine/money';
import { bulkApproveAction } from './actions';

const BOXES = 'input[form="bulk-approve"][name="ids"]';
const boxes = () => [...document.querySelectorAll<HTMLInputElement>(BOXES)];
/** Tell everything watching (this bar, the header box) that the selection changed. */
const announce = () => document.dispatchEvent(new Event('change', { bubbles: true }));

export function setAllChecked(checked: boolean) {
  for (const b of boxes()) b.checked = checked;
  announce();
}

/** The checkbox in the table header: ticks or unticks every draft on the page. */
export function SelectAllBox() {
  const [state, setState] = useState({ checked: false, some: false });
  useEffect(() => {
    const read = () => {
      const all = boxes();
      const checked = all.filter((b) => b.checked).length;
      setState({ checked: checked > 0 && checked === all.length, some: checked > 0 && checked < all.length });
    };
    read();
    document.addEventListener('change', read);
    return () => document.removeEventListener('change', read);
  }, []);
  return (
    <input
      type="checkbox"
      checked={state.checked}
      ref={(el) => { if (el) el.indeterminate = state.some; }}
      onChange={(e) => setAllChecked(e.target.checked)}
      aria-label="Select every draft on this page"
      className="h-4 w-4"
    />
  );
}

/**
 * The bulk approve bar above the drafts list (Admins). The row checkboxes belong to this form through their
 * `form` attribute, so the table itself stays a server component. "Approve all" posts every draft the current
 * filters show — including pages not on screen — and asks once before it does.
 */
export function BulkApproveBar({ filter, drafts }: { filter: Record<string, string>; drafts: number }) {
  const [state, action, pending] = useActionState(bulkApproveAction, undefined);
  const [selected, setSelected] = useState({ count: 0, usd: 0 });
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const read = () => {
      const checked = boxes().filter((b) => b.checked);
      setSelected({ count: checked.length, usd: checked.reduce((a, b) => a + Number(b.dataset.usd || 0), 0) });
    };
    document.addEventListener('change', read);
    return () => document.removeEventListener('change', read);
  }, []);

  return (
    <form
      id="bulk-approve"
      action={(fd: FormData) => {
        setSelected({ count: 0, usd: 0 });
        setConfirming(false);
        action(fd);
      }}
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-vf-line bg-brand-soft py-2 pr-2 pl-4 text-sm text-ink"
    >
      {/* the filters travel with "approve all", so it posts exactly what is being looked at */}
      {Object.entries(filter).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <span>
        <b>{selected.count} selected</b>
        {selected.count > 0 && <> · <span className="tabular">USD {formatCents(selected.usd)}</span></>}
        {drafts > selected.count && <span className="text-ink-2"> · {drafts} draft{drafts === 1 ? '' : 's'} in this view</span>}
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setAllChecked(boxes().some((b) => !b.checked))} className="rounded-md border border-ink/30 bg-surface px-3 py-1.5 text-sm font-medium hover:border-ink">
          Select all on this page
        </button>
        <button type="submit" disabled={pending || selected.count === 0} className={APPROVE}>
          {pending ? 'Posting…' : `Approve & post${selected.count ? ` ${selected.count}` : ''}`}
        </button>
        {confirming ? (
          <>
            <button type="submit" name="scope" value="all" disabled={pending} className={APPROVE}>
              {pending ? 'Posting…' : `Yes, post all ${drafts}`}
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="rounded-md border border-ink/30 bg-surface px-3 py-1.5 text-sm hover:border-ink">
              Cancel
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} disabled={pending || drafts === 0} className="rounded-md border border-ink/30 bg-surface px-3 py-1.5 text-sm font-medium hover:border-ink disabled:opacity-50">
            Approve all {drafts}
          </button>
        )}
      </span>
      {confirming && (
        <p className="w-full pb-1 text-xs text-ink-2">
          This posts all {drafts} draft{drafts === 1 ? '' : 's'} matching the filters above, not just this page. Each one is checked as it posts; if one cannot be posted, it stops there and says which.
        </p>
      )}
      {state && <div className="w-full pb-1"><FormMessage state={state} /></div>}
    </form>
  );
}
