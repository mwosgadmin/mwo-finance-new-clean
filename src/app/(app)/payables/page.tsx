import { getCurrencyLabel } from '@/lib/dal/post';
import Link from 'next/link';
import { EntryStatusTag, firstParam, Money, type SearchParams } from '@/components/ledger';
import { requireUser } from '@/lib/dal/session';
import { getPayables } from '@/lib/dal/tracker';
import { monthLong } from '@/lib/format';
import { PaidToggle } from '../sub-accounts/paid-toggle';

/** One acknowledgement sheet: a liquidation month on one tracker. */
interface Sheet {
  month: string;
  fund: string;
  fundTitle: string;
  local: number;
  usd: number;
  payors: number;
}

export default async function PayablesPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const includePaid = firstParam(sp.paid) === 'all';
  const [user, payors, cur] = await Promise.all([requireUser(), getPayables(includePaid), getCurrencyLabel()]);
  const isAdmin = user.role === 'ADMIN';

  const owed = payors.filter((p) => p.count > 0);
  const total = owed.reduce((t, p) => ({ local: t.local + p.local, usd: t.usd + p.usd, count: t.count + p.count }), { local: 0, usd: 0, count: 0 });

  // the acknowledgement sheets to print: one per liquidation month and tracker that still owes something
  const sheets = new Map<string, Sheet & { names: Set<string> }>();
  for (const p of payors) {
    for (const m of p.months) {
      for (const l of m.lines) {
        if (l.entry.paid !== false) continue;
        const key = `${m.month}|${l.fund}`;
        const s = sheets.get(key) ?? { month: m.month, fund: l.fund, fundTitle: l.fundTitle, local: 0, usd: 0, payors: 0, names: new Set<string>() };
        if (l.owed.currency === 'LOCAL') s.local += l.owed.amount; else s.usd += l.owed.amount;
        s.names.add(p.payor);
        sheets.set(key, s);
      }
    }
  }
  const sheetList = [...sheets.values()]
    .map((s) => ({ ...s, payors: s.names.size }))
    .sort((a, b) => b.month.localeCompare(a.month) || a.fundTitle.localeCompare(b.fundTitle));

  return (
    <div className="max-w-5xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Payables</h1>
          <p className="text-sm text-muted">
            What the office owes staff who paid out of their own pocket · grouped by liquidation month
          </p>
        </div>
        <Link
          href={includePaid ? '/payables' : '/payables?paid=all'}
          className="text-sm text-ink-2 underline hover:text-ink"
        >
          {includePaid ? 'Show only what is owed' : 'Show lines already paid too'}
        </Link>
      </header>

      <section aria-label="Total owed" className="grid gap-3 sm:grid-cols-3">
        <div className={`rounded-xl border p-4 ${total.count ? 'border-warn/30 bg-warn-soft' : 'border-line bg-surface'}`}>
          <div className="text-xs text-ink-2">Owed in {cur}</div>
          <div className="mt-1 text-xl font-semibold"><Money cents={total.local} currency={cur} /></div>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="text-xs text-ink-2">Owed in USD</div>
          <div className="mt-1 text-xl font-semibold"><Money cents={total.usd} /></div>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="text-xs text-ink-2">Waiting to be paid back</div>
          <div className="mt-1 text-xl font-semibold">
            {total.count} {total.count === 1 ? 'line' : 'lines'}
            <span className="text-sm font-normal text-muted"> · {owed.length} {owed.length === 1 ? 'payor' : 'payors'}</span>
          </div>
        </div>
      </section>

      {sheetList.length > 0 && (
        <section aria-labelledby="sheets" className="space-y-2">
          <h2 id="sheets" className="text-base font-semibold">Acknowledgement sheets</h2>
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {sheetList.map((s) => (
              <li key={`${s.month}-${s.fund}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5">
                <div className="min-w-0">
                  <div className="text-sm font-medium">Reimbursements for {monthLong(s.month)} — {s.fundTitle}</div>
                  <div className="text-xs text-muted">{s.payors} {s.payors === 1 ? 'person' : 'people'} to sign</div>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <span className="text-ink-2">
                    {s.local !== 0 && <Money cents={s.local} currency={cur} />}
                    {s.local !== 0 && s.usd !== 0 && ' · '}
                    {s.usd !== 0 && <Money cents={s.usd} />}
                  </span>
                  <Link
                    href={`/payables/ack?month=${s.month}&fund=${encodeURIComponent(s.fund)}`}
                    className="rounded-md border border-axis px-2.5 py-1 text-sm hover:border-ink-2"
                  >
                    Print
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="by-payor" className="space-y-2">
        <h2 id="by-payor" className="text-base font-semibold">By payor</h2>
        {!payors.length && (
          <p className="rounded-lg border border-line bg-surface px-4 py-8 text-center text-ink-2">
            Nothing owed — every payor has been paid back.
          </p>
        )}
        <div className="space-y-2">
          {payors.map((p) => (
            <details key={p.payor} className="rounded-xl border border-line bg-surface" open={p.count > 0 && payors.length <= 3}>
              <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
                <span className="font-medium">
                  {p.payor}
                  <span className="ml-2 text-xs font-normal text-muted">
                    {p.count ? `${p.count} ${p.count === 1 ? 'line' : 'lines'} owed` : 'nothing owed'}
                  </span>
                </span>
                <span className="text-sm">
                  {p.local !== 0 && <Money cents={p.local} currency={cur} />}
                  {p.local !== 0 && p.usd !== 0 && <span className="text-muted"> · </span>}
                  {p.usd !== 0 && <Money cents={p.usd} />}
                  {!p.local && !p.usd && <span className="text-muted">—</span>}
                </span>
              </summary>

              <div className="space-y-4 border-t border-line p-4">
                {p.months.map((m) => (
                  <div key={m.month} className="space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-medium">{monthLong(m.month)}</h3>
                      <span className="text-xs text-ink-2">
                        {m.local !== 0 && <Money cents={m.local} currency={cur} />}
                        {m.local !== 0 && m.usd !== 0 && ' · '}
                        {m.usd !== 0 && <Money cents={m.usd} />}
                        {!m.local && !m.usd && <span className="text-muted">paid</span>}
                      </span>
                    </div>
                    <table className="w-full table-fixed text-xs sm:text-sm">
                      <thead className="text-[11px] tracking-wide text-ink-2 uppercase">
                        <tr className="border-b border-line">
                          <th className="w-16 px-2 py-1.5 text-left font-medium">Paid</th>
                          <th className="w-20 px-2 py-1.5 text-left font-medium">Date</th>
                          <th className="px-2 py-1.5 text-left font-medium">Payee · particulars</th>
                          <th className="w-28 px-2 py-1.5 text-right font-medium">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {m.lines.map((l) => (
                          <tr key={l.entry.id} className="border-b border-line/70 align-top last:border-0">
                            <td className="px-2 py-1.5">
                              <PaidToggle id={l.entry.id} payor={l.entry.payor ?? p.payor} paid={l.entry.paid ?? true} canChange={isAdmin} />
                            </td>
                            <td className="px-2 py-1.5">
                              <Link href={`/ledgers/${encodeURIComponent(l.entry.id)}`} className="whitespace-nowrap hover:underline">
                                {l.entry.date}
                              </Link>
                              <div className="-ml-1.5 mt-0.5"><EntryStatusTag status={l.entry.status} /></div>
                            </td>
                            <td className="px-2 py-1.5">
                              <div className="truncate font-medium" title={l.entry.payee}>
                                {l.entry.payee || <span className="font-normal text-muted">—</span>}
                              </div>
                              <div className="line-clamp-2 text-xs text-ink-2" title={l.entry.particulars}>{l.entry.particulars}</div>
                              <div className="text-xs text-muted">{l.fundTitle}</div>
                            </td>
                            <td className="px-2 py-1.5 text-right">
                              <Money cents={l.owed.amount} currency={l.owed.currency === 'LOCAL' ? cur : l.owed.currency} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            </details>
          ))}
        </div>
      </section>

      {!isAdmin && payors.length > 0 && (
        <p className="text-xs text-muted">Only an Admin can tick a line as paid back.</p>
      )}
    </div>
  );
}
