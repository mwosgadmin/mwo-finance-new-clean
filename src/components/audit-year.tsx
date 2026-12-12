'use client';

import { chooseAuditYear } from '@/app/(app)/audit/actions';

/**
 * The year dropdown that sits above the Audit tabs. Changing it submits straight away, which stores the year for
 * the session and returns to the same tab; the explicit button is there for anyone without JavaScript.
 */
export function AuditYearPicker({ years, current, path }: { years: readonly string[]; current: string; path: string }) {
  return (
    <form action={chooseAuditYear} className="flex items-end gap-2">
      <input type="hidden" name="path" value={path} />
      <label className="block text-xs text-ink-2">
        Year
        <select
          name="year"
          defaultValue={current}
          onChange={(e) => e.currentTarget.form?.requestSubmit()}
          className="mt-1 block rounded-md border border-line bg-surface px-2 py-1.5 text-sm text-ink"
        >
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </label>
      <noscript>
        <button type="submit" className="rounded-md border border-line px-2.5 py-1.5 text-sm hover:border-axis">Show</button>
      </noscript>
    </form>
  );
}
