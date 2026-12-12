import { getTimeZone } from '@/lib/dal/post';
import { dateTimeIn } from '@/lib/post';
import Link from 'next/link';
import { getYears } from '@/lib/dal/settings';
import { formatCents } from '@/lib/engine/money';
import { YearForm } from '../forms';

const when = (d: Date | null, timeZone: string) => (d ? dateTimeIn(timeZone, d) : '');

export default async function CloseYearPage() {
  const [{ booksYear, years, carry }, tz] = await Promise.all([getYears(), getTimeZone()]);
  const totals = carry.balances.reduce((t, b) => ({ inVf: t.inVf + b.inVf, inRegular: t.inRegular + b.inRegular, cash: t.cash + b.cash }), { inVf: 0, inRegular: 0, cash: 0 });
  const carryTotal = carry.authorities.reduce((s, a) => s + a.carry, 0);

  return (
    <div className="max-w-5xl space-y-6">
      <header>
        <Link href="/settings" className="text-xs text-ink-2 hover:underline">← Settings</Link>
        <h1 className="mt-1 text-xl font-semibold">Close year</h1>
        <p className="mt-1 text-sm text-ink-2">
          Closing a year locks it: no entry dated in that year can be added, edited, approved or voided until an Admin reopens it.
          Download a backup first.
        </p>
      </header>

      <section className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full text-sm">
          <thead className="bg-sunken text-[11px] tracking-wide text-ink-2 uppercase">
            <tr className="border-b border-line text-left">
              <th className="px-3 py-2 font-medium">Year</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 text-right font-medium">Entries</th>
              <th className="px-3 py-2 font-medium">Close or reopen</th>
            </tr>
          </thead>
          <tbody>
            {years.map((y) => (
              <tr key={y.year} className="border-b border-line align-top last:border-0">
                <td className="px-3 py-3 font-medium">{y.year}{y.year === booksYear && <span className="ml-1.5 text-xs font-normal text-muted">books year</span>}</td>
                <td className="px-3 py-3">
                  {y.status === 'CLOSED'
                    ? <><span className="rounded bg-sunken px-1.5 text-xs">Closed</span><div className="mt-1 text-xs text-muted">{when(y.closedAt, tz)} · {y.closedBy}</div></>
                    : <span className="rounded bg-good-soft px-1.5 text-xs text-good">Open</span>}
                </td>
                <td className="px-3 py-3 text-right tabular">{y.entries.toLocaleString('en-US')}</td>
                <td className="px-3 py-3"><YearForm year={y.year} status={y.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold">What {booksYear} would carry into {booksYear + 1}</h2>
          <p className="text-xs text-ink-2">
            As the books stand today. Balances at 31 December become next year&apos;s opening balances; each authority&apos;s undrawn
            money and the cash drawn under it become its {booksYear + 1} line.
          </p>
        </div>

        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-sm">
            <caption className="px-3 pt-3 text-left text-xs font-medium text-ink-2">Balances by sub-account (USD)</caption>
            <thead className="text-[11px] tracking-wide text-ink-2 uppercase">
              <tr className="border-b border-line">
                <th className="px-3 py-2 text-left font-medium">Sub-account</th>
                <th className="px-3 py-2 text-right font-medium">VF Collection Fund</th>
                <th className="px-3 py-2 text-right font-medium">Regular Fund</th>
                <th className="px-3 py-2 text-right font-medium">Cash on hand</th>
              </tr>
            </thead>
            <tbody>
              {carry.balances.map((b) => (
                <tr key={b.fund} className="border-b border-line/70 last:border-0">
                  <td className="px-3 py-1.5">{b.fund} <span className="text-xs text-muted">{b.name}</span></td>
                  <td className="px-3 py-1.5 text-right tabular">{b.inVf ? formatCents(b.inVf) : ''}</td>
                  <td className="px-3 py-1.5 text-right tabular">{b.inRegular ? formatCents(b.inRegular) : ''}</td>
                  <td className={`px-3 py-1.5 text-right tabular ${b.cash < -5 ? 'text-critical' : ''}`}>{b.cash ? formatCents(b.cash) : ''}</td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td className="px-3 py-2">Total</td>
                <td className="px-3 py-2 text-right tabular">{formatCents(totals.inVf)}</td>
                <td className="px-3 py-2 text-right tabular">{formatCents(totals.inRegular)}</td>
                <td className="px-3 py-2 text-right tabular">{formatCents(totals.cash)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-sm">
            <caption className="px-3 pt-3 text-left text-xs font-medium text-ink-2">Authorities with money left (USD)</caption>
            <thead className="text-[11px] tracking-wide text-ink-2 uppercase">
              <tr className="border-b border-line">
                <th className="px-3 py-2 text-left font-medium">Authority</th>
                <th className="px-3 py-2 text-left font-medium">Sub-account</th>
                <th className="px-3 py-2 text-right font-medium">Undrawn</th>
                <th className="px-3 py-2 text-right font-medium">Cash on hand</th>
                <th className="px-3 py-2 text-right font-medium">{booksYear + 1} line</th>
              </tr>
            </thead>
            <tbody>
              {carry.authorities.map((a) => (
                <tr key={`${a.ref}-${a.fund}`} className="border-b border-line/70 last:border-0">
                  <td className="px-3 py-1.5"><Link href={`/settings/authorities/${encodeURIComponent(a.ref)}`} className="hover:underline">{a.ref}</Link></td>
                  <td className="px-3 py-1.5">{a.fund}</td>
                  <td className="px-3 py-1.5 text-right tabular">{formatCents(a.unwithdrawn)}</td>
                  <td className={`px-3 py-1.5 text-right tabular ${a.cash < -5 ? 'text-critical' : ''}`}>{formatCents(a.cash)}</td>
                  <td className="px-3 py-1.5 text-right font-medium tabular">{formatCents(a.carry)}</td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td className="px-3 py-2" colSpan={4}>Total to carry</td>
                <td className="px-3 py-2 text-right tabular">{formatCents(carryTotal)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className="rounded-md border border-dashed border-axis bg-warn-soft/50 p-3 text-xs text-ink-2">
          Closing locks the year but does not yet write {booksYear + 1}&apos;s opening balances or authority lines. The app keeps one
          books year at a time ({booksYear}), so rolling into {booksYear + 1} is a separate step to do with the accountants before
          1 January — this table is what it will carry.
        </p>
      </section>
    </div>
  );
}
