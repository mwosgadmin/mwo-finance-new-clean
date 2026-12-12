import Link from 'next/link';
import { notFound } from 'next/navigation';
import { firstParam, type SearchParams } from '@/components/ledger';
import { monthName, Paper, TD, TH } from '@/components/reports/paper';
import { PrintButton } from '@/app/(app)/reports/report-buttons';
import { getBooks } from '@/lib/dal/books';
import { getCurrencyLabel, getPostSettings } from '@/lib/dal/post';
import { postTitle } from '@/lib/post';
import { getReportNames } from '@/lib/dal/reports';
import { getPayables } from '@/lib/dal/tracker';
import { trackerConfig } from '@/lib/engine';
import { formatCents } from '@/lib/engine/money';

/** One payor's share of a month's reimbursements. */
interface Owed {
  payor: string;
  local: number;
  usd: number;
}

/**
 * The acknowledgement sheet a payor signs when the office pays them back: name, amount, signature. One sheet covers
 * one liquidation month on one tracker.
 */
export default async function AcknowledgementPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const month = firstParam(sp.month);
  const [books, cur, post] = await Promise.all([getBooks(), getCurrencyLabel(), getPostSettings()]);
  const postName = postTitle(post);
  const config = trackerConfig(books, firstParam(sp.fund));
  if (!config || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) notFound();

  const [payors, names] = await Promise.all([getPayables(), getReportNames()]);
  const owed: Owed[] = [];
  for (const p of payors) {
    const line = { payor: p.payor, local: 0, usd: 0 };
    for (const m of p.months) {
      if (m.month !== month) continue;
      for (const l of m.lines) {
        if (l.fund !== config.fund || l.entry.paid !== false) continue;
        if (l.owed.currency === 'LOCAL') line.local += l.owed.amount; else line.usd += l.owed.amount;
      }
    }
    if (line.local || line.usd) owed.push(line);
  }
  owed.sort((a, b) => a.payor.localeCompare(b.payor));
  const total = owed.reduce((t, o) => ({ local: t.local + o.local, usd: t.usd + o.usd }), { local: 0, usd: 0 });
  const title = `REIMBURSEMENTS FOR ${monthName(month).toUpperCase()} — ${config.title.toUpperCase()}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/payables" className="text-xs text-ink-2 hover:underline">← Payables</Link>
        <PrintButton />
      </div>

      <Paper>
        <header className="text-center">
          <div>{names.entity || postName}</div>
          <h2 className="mt-2 text-[13px] font-bold tracking-wide">{title}</h2>
        </header>

        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={`${TH} w-8`}>No.</th>
              <th className={TH}>Name</th>
              <th className={`${TH} w-28`}>Amount</th>
              <th className={`${TH} w-56`}>Signature</th>
            </tr>
          </thead>
          <tbody>
            {owed.map((o, i) => (
              <tr key={o.payor}>
                <td className={`${TD} text-center`}>{i + 1}</td>
                <td className={TD}>{o.payor}</td>
                <td className={`${TD} text-right tabular whitespace-nowrap`}>
                  {o.local !== 0 && <div>{cur} {formatCents(o.local)}</div>}
                  {o.usd !== 0 && <div>USD {formatCents(o.usd)}</div>}
                </td>
                {/* room to sign */}
                <td className={`${TD} h-10`} />
              </tr>
            ))}
            {!owed.length && (
              <tr>
                <td className={`${TD} text-center`} colSpan={4}>Nothing owed for this month.</td>
              </tr>
            )}
            {owed.length > 0 && (
              <tr>
                <td className={`${TD} text-center`} />
                <td className={`${TD} font-bold`}>TOTAL</td>
                <td className={`${TD} text-right font-bold tabular whitespace-nowrap`}>
                  {total.local !== 0 && <div>{cur} {formatCents(total.local)}</div>}
                  {total.usd !== 0 && <div>USD {formatCents(total.usd)}</div>}
                </td>
                <td className={TD} />
              </tr>
            )}
          </tbody>
        </table>

        <p className="pt-2">
          Received from the {names.entity || postName} the amount written against my name, in full payment of
          the expenses I paid for the office during {monthName(month)}.
        </p>
      </Paper>
    </div>
  );
}
