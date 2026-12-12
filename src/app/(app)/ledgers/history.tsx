import type { AuditEntry } from '@/lib/db/entries';
import { formatCents } from '@/lib/engine/money';
import { dateTimeIn } from '@/lib/post';

const ACTION_LABEL: Record<string, string> = { CREATE: 'Created', EDIT: 'Edited', APPROVE: 'Approved and posted', VOID: 'Voided' };
const MONEY_FIELDS = new Set(['amount', 'usd', 'local', 'debit', 'credit', 'runningBalance']);
const SKIP = new Set(['id', 'matchedLedgerIds']);

/** A moment in the post's time zone (Settings → Post & currency). */
export const stamp = (d: Date, timeZone: string) => dateTimeIn(timeZone, d);

const show = (field: string, v: unknown): string => {
  if (v === null || v === undefined || v === '') return '—';
  if (MONEY_FIELDS.has(field) && typeof v === 'number') return formatCents(v);
  return String(v);
};

/** Field-by-field differences between the row before and after a change. */
function changes(before: Record<string, unknown> | null, after: Record<string, unknown> | null): [string, string, string][] {
  if (!before || !after) return [];
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((k) => !SKIP.has(k) && JSON.stringify(before[k] ?? null) !== JSON.stringify(after[k] ?? null))
    .map((k) => [k, show(k, before[k]), show(k, after[k])]);
}

export function HistoryList({ history, timeZone }: { history: AuditEntry[]; timeZone: string }) {
  if (!history.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold">History</h2>
      <ol className="divide-y divide-line rounded-lg border border-line bg-surface">
        {history.map((h) => {
          const diff = h.action === 'EDIT' ? changes(h.before, h.after) : [];
          return (
            <li key={h.id} className="px-4 py-2.5 text-sm">
              <div className="flex flex-wrap justify-between gap-x-4">
                <span>
                  <span className="font-medium">{ACTION_LABEL[h.action] ?? h.action}</span>
                  {h.action === 'CREATE' && h.after?.status === 'DRAFT' && <span className="text-ink-2"> as a draft</span>}
                  <span className="text-ink-2"> by {h.by}</span>
                </span>
                <span className="text-xs text-muted">{stamp(h.at, timeZone)}</span>
              </div>
              {h.reason && <p className="mt-0.5 text-ink-2">Reason: {h.reason}</p>}
              {diff.length > 0 && (
                <ul className="mt-1 space-y-0.5 text-xs text-ink-2">
                  {diff.map(([field, from, to]) => (
                    <li key={field} className="break-words"><span className="text-muted">{field}:</span> {from} → <span className="text-ink">{to}</span></li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
