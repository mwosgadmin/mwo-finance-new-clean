import { getTimeZone } from '@/lib/dal/post';
import { dateTimeIn } from '@/lib/post';
import Link from 'next/link';
import { getLiquidationMonths } from '@/lib/dal/settings';
import { monthLong } from '@/lib/format';
import { LockAnyMonthForm, MonthLockForm } from '../forms';

const when = (d: Date | null, timeZone: string) => (d ? dateTimeIn(timeZone, d) : '');

export default async function LiquidationMonthsPage() {
  const [{ months, nextOpen }, tz] = await Promise.all([getLiquidationMonths(), getTimeZone()]);
  const locked = months.filter((m) => m.status === 'LOCKED');

  return (
    <div className="max-w-5xl space-y-6">
      <header>
        <Link href="/settings" className="text-xs text-ink-2 hover:underline">← Settings</Link>
        <h1 className="mt-1 text-xl font-semibold">Lock liquidation months</h1>
        <p className="mt-1 text-sm text-ink-2">
          Lock a month once its reports have gone in. A transaction can still be <b>dated</b> in a locked month — it
          just cannot be <b>reported</b> in one, so it falls to the next month still open. That keeps a submitted
          CDRec from changing under you.
        </p>
      </header>

      <section className="rounded-lg border border-line bg-surface p-4">
        <p className="text-sm">
          A transaction entered today would be reported in{' '}
          <b>{monthLong(nextOpen)}</b>
          {locked.length > 0 && <span className="text-ink-2"> · locked: {locked.map((m) => m.month).join(', ')}</span>}
        </p>
      </section>

      <section className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full text-sm">
          <thead className="bg-sunken text-[11px] tracking-wide text-ink-2 uppercase">
            <tr className="border-b border-line text-left">
              <th className="px-3 py-2 font-medium">Liquidation month</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 text-right font-medium">Entries reported</th>
              <th className="px-3 py-2 font-medium">Lock or reopen</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m.month} className="border-b border-line align-top last:border-0">
                <td className="px-3 py-3 font-medium whitespace-nowrap">
                  {monthLong(m.month)}
                  {m.month === nextOpen && <span className="ml-1.5 text-xs font-normal text-muted">next open</span>}
                </td>
                <td className="px-3 py-3">
                  {m.status === 'LOCKED'
                    ? (
                      <>
                        <span className="rounded bg-sunken px-1.5 text-xs">Locked</span>
                        <div className="mt-1 text-xs text-muted">{when(m.lockedAt, tz)}{m.lockedBy && ` · ${m.lockedBy}`}</div>
                        {m.reason && <div className="text-xs text-muted">{m.reason}</div>}
                      </>
                    )
                    : <span className="rounded bg-good-soft px-1.5 text-xs text-good">Open</span>}
                </td>
                <td className="px-3 py-3 text-right tabular">{m.entries.toLocaleString('en-US')}</td>
                <td className="px-3 py-3"><MonthLockForm month={m.month} status={m.status} /></td>
              </tr>
            ))}
            {!months.length && <tr><td colSpan={4} className="px-3 py-8 text-center text-ink-2">No liquidation months yet.</td></tr>}
          </tbody>
        </table>
      </section>

      <section className="space-y-2 rounded-lg border border-line bg-surface p-4">
        <h2 className="text-sm font-semibold">Lock a month that has no entries yet</h2>
        <p className="text-xs text-ink-2">Months with entries are in the list above. Use this to close a month off in advance.</p>
        <LockAnyMonthForm defaultMonth={nextOpen} />
      </section>

      <p className="text-xs text-muted">
        Locking a month does not change any entry already reported in it, and an Admin can reopen it at any time.
        Every lock and reopen is kept in the audit log with who did it and why.
      </p>
    </div>
  );
}
