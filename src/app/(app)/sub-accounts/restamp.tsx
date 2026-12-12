'use client';

import { useActionState } from 'react';
import { APPROVE, FormMessage } from '@/components/form-message';
import { formatCents } from '@/lib/engine/money';
import { rate as formatRate } from '@/lib/format';
import { monthLong } from '@/lib/format';
import { restampAction, type TrackerFormState } from './actions';

export interface RestampRow {
  id: string;
  date: string;
  payee: string;
  amount: number;
  pool: string;
  from: { authorityRef: string; fxRate: number | null };
  to: { authorityRef: string; fxRate: number | null };
}

const lot = (a: { authorityRef: string; fxRate: number | null }) =>
  `${a.authorityRef || 'no authority'}${a.fxRate ? ` @ ${formatRate(a.fxRate)}` : ''}`;

/**
 * Re-stamping a month (Admins). A payment entered after the month's later withdrawals have landed can sit on a
 * cash lot that was already spent; this moves each one onto the lot that actually funded it. Amounts, dates and
 * classifications never move — only which cash paid it, and so the rate it converts at.
 */
export function RestampPanel({
  fund, month, rows, needSplit, settled,
}: { fund: string; month: string; rows: RestampRow[]; needSplit: RestampRow[]; settled: number }) {
  const [state, action, pending] = useActionState<TrackerFormState, FormData>(restampAction, undefined);

  if (!rows.length && !needSplit.length) {
    return (
      <p className="rounded-lg border border-line bg-surface px-4 py-2.5 text-sm text-ink-2">
        {monthLong(month)} onward: all {settled} {settled === 1 ? 'payment is' : 'payments are'} charged to the cash that funded them.
        {state && <span className="mt-1 block"><FormMessage state={state} /></span>}
      </p>
    );
  }

  return (
    <section className="space-y-3 rounded-xl border border-warn/40 bg-warn-soft/60 p-4 text-sm">
      <div>
        <h2 className="font-medium">
          {rows.length > 0
            ? `${rows.length} ${rows.length === 1 ? 'payment is' : 'payments are'} charged to cash that was already spent`
            : `${needSplit.length} ${needSplit.length === 1 ? 'payment needs' : 'payments need'} splitting`}
          <span className="font-normal text-ink-2"> · {monthLong(month)} onward</span>
        </h2>
        <p className="mt-1 text-xs text-ink-2">
          Re-stamping moves them onto the oldest cash lot that covers them — earlier withdrawals are spent first — and
          nothing else: the amount, the date and
          the classification stay as they are. Each move is kept in the entry&rsquo;s history with the authority and rate
          it had before. A payment whose rate or authority you set by hand is never touched. It settles this month
          and every later one together: doing one month alone would unsettle the rest.
        </p>
      </div>

      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-md border border-line bg-surface">
          <table className="w-full text-xs">
            <thead className="bg-sunken text-[11px] tracking-wide text-ink-2 uppercase">
              <tr className="border-b border-line text-left">
                <th className="px-2 py-1.5 font-medium">Entry</th>
                <th className="px-2 py-1.5 font-medium">Date</th>
                <th className="px-2 py-1.5 font-medium">Payee</th>
                <th className="px-2 py-1.5 text-right font-medium">Amount</th>
                <th className="px-2 py-1.5 font-medium">From</th>
                <th className="px-2 py-1.5 font-medium">To</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-line/70 last:border-0">
                  <td className="px-2 py-1.5 whitespace-nowrap">{r.id}</td>
                  <td className="px-2 py-1.5 whitespace-nowrap">{r.date}</td>
                  <td className="px-2 py-1.5">{r.payee}</td>
                  <td className="px-2 py-1.5 text-right tabular whitespace-nowrap">{formatCents(r.amount)}</td>
                  <td className="px-2 py-1.5 whitespace-nowrap text-muted">{lot(r.from)}</td>
                  <td className="px-2 py-1.5 whitespace-nowrap">{lot(r.to)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {needSplit.length > 0 && (
        <details className="rounded-md border border-line bg-surface px-3 py-2">
          <summary className="cursor-pointer text-xs">
            {needSplit.length} {needSplit.length === 1 ? 'payment spans' : 'payments span'} two lots and {needSplit.length === 1 ? 'is' : 'are'} left alone
          </summary>
          <p className="mt-1 text-[11px] text-ink-2">
            No single lot covers these, so each would need two rows. Re-stamping will not divide a row that already
            exists — void it and enter it again from this tracker, which proposes the split.
          </p>
          <ul className="mt-1.5 space-y-0.5 text-[11px]">
            {needSplit.map((r) => (
              <li key={r.id} className="tabular">
                {r.id} · {r.date} · {formatCents(r.amount)} · {r.payee}
              </li>
            ))}
          </ul>
        </details>
      )}

      {rows.length > 0 && (
        <form action={action} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="fund" value={fund} />
          <input type="hidden" name="month" value={month} />
          <button type="submit" disabled={pending} className={APPROVE}>
            {pending ? 'Re-stamping…' : `Re-stamp ${monthLong(month)} onward`}
          </button>
          <span className="text-xs text-ink-2">{settled} already right{needSplit.length > 0 && ` · ${needSplit.length} left alone`}</span>
        </form>
      )}
      {state && <FormMessage state={state} />}
    </section>
  );
}
