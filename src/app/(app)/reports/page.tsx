import Link from 'next/link';
import { getTimeZone } from '@/lib/dal/post';
import { FIELD, firstParam, type SearchParams } from '@/components/ledger';
import { getBooks } from '@/lib/dal/books';
import { getReportNames, getSavedReports } from '@/lib/dal/reports';
import { requireUser } from '@/lib/dal/session';
import { BANK_KIND_LABEL, isSystemFund, REPORT_TYPE_LABEL, REPORT_TYPES, reportMonths, type BankKind } from '@/lib/engine';
import { currencyLabel } from '@/lib/post';
import { monthLong } from '@/lib/format';
import { REPORT_NAME_KEYS, REPORT_NAME_LABEL } from '@/lib/reportNames';
import { stamp } from '../ledgers/history';

const STATUS_LABEL = { SAVED: 'Saved', SUBMITTED: 'Submitted', SUPERSEDED: 'Superseded' } as const;

export default async function ReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const filter = { type: firstParam(sp.type), fund: firstParam(sp.fund), month: firstParam(sp.month) };
  const [user, books, saved, names, tz] = await Promise.all([requireUser(), getBooks(), getSavedReports(filter), getReportNames(), getTimeZone()]);
  const months = reportMonths(books);
  const funds = books.funds.filter((f) => !isSystemFund(f.id)).sort((a, b) => a.name.localeCompare(b.name));
  const banks = books.accounts.filter((a) => a.kind === 'VF' || a.kind === 'REGULAR');
  const cur = currencyLabel(books);
  const fundName = (id: string) => books.funds.find((f) => f.id === id)?.name ?? id;
  const namesMissing = REPORT_NAME_KEYS.filter((k) => !names[k]);

  return (
    <div className="max-w-6xl space-y-8">
      <header>
        <h1 className="text-xl font-semibold">Reports</h1>
        <p className="text-sm text-muted">Generate, check and save the monthly reports; print or save them as PDF.</p>
      </header>

      <section aria-labelledby="generate" className="space-y-3">
        <h2 id="generate" className="text-base font-semibold">Generate a report</h2>
        <form action="/reports/preview" className="grid gap-3 rounded-lg border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block text-xs text-ink-2 sm:col-span-2 lg:col-span-1">
            Report
            <select name="type" defaultValue="CDREC" className={FIELD}>
              {REPORT_TYPES.map((t) => <option key={t} value={t}>{REPORT_TYPE_LABEL[t]}</option>)}
            </select>
          </label>
          <label className="block text-xs text-ink-2">
            Sub-account <span className="text-muted">(bank reconciliation: the bank account)</span>
            <select name="fund" defaultValue={funds.find((f) => f.category === 'MOOE')?.id ?? funds[0]?.id} className={FIELD}>
              <optgroup label="Sub-accounts">
                {funds.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </optgroup>
              {banks.length > 0 && (
                <optgroup label="Bank accounts (bank reconciliation)">
                  {banks.map((a) => <option key={a.id} value={a.id}>{a.name} · {BANK_KIND_LABEL[a.kind as BankKind]}</option>)}
                </optgroup>
              )}
            </select>
          </label>
          <label className="block text-xs text-ink-2">
            Liquidation month
            <select name="month" defaultValue={months[0]} className={FIELD}>
              {months.map((m) => <option key={m} value={m}>{monthLong(m)}</option>)}
            </select>
          </label>
          <label className="block text-xs text-ink-2">
            {cur} per USD <span className="text-muted">(Summary only)</span>
            <input name="local" inputMode="decimal" placeholder="1.2800" className={`${FIELD} tabular`} />
          </label>
          <label className="block text-xs text-ink-2">
            PHP per USD <span className="text-muted">(Summary only)</span>
            <input name="php" inputMode="decimal" placeholder="56.5000" className={`${FIELD} tabular`} />
          </label>
          <div className="flex items-end">
            <button type="submit" className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-on-brand shadow-sm hover:opacity-90">Preview</button>
          </div>
        </form>
        <p className="text-xs text-muted">
          MOOE and AKSYON Fund sub-accounts have a CDRec and a CDReg; the others a CDRec only. The bank reconciliation is the
          running grid for one bank account. The COA single-month VF reconciliation waits for the actual collections; the
          annual report waits for its layout.
        </p>
      </section>

      <section aria-labelledby="names" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="names" className="text-base font-semibold">Names on reports</h2>
          {user.role === 'ADMIN' && <Link href="/reports/names" className="text-sm text-ink-2 underline hover:text-ink">Edit names</Link>}
        </div>
        {namesMissing.length > 0 && (
          <p className="flex gap-1.5 text-sm"><span aria-hidden className="text-critical">⚠</span>
            Not set yet: {namesMissing.map((k) => REPORT_NAME_LABEL[k].label).join(', ')}.{user.role !== 'ADMIN' && ' Ask an Admin to set them.'}
          </p>
        )}
        <dl className="grid gap-x-6 gap-y-1 rounded-lg border border-line bg-surface p-4 text-sm sm:grid-cols-[14rem_1fr]">
          {REPORT_NAME_KEYS.map((k) => (
            <div key={k} className="contents">
              <dt className="text-xs text-ink-2 sm:py-0.5">{REPORT_NAME_LABEL[k].label}</dt>
              <dd className="pb-1 sm:py-0.5">{names[k] || <span className="text-muted">—</span>}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="previous" className="space-y-3">
        <h2 id="previous" className="text-base font-semibold">Previous reports</h2>
        <form className="grid gap-3 rounded-lg border border-line bg-surface p-3 sm:grid-cols-4">
          <label className="block text-xs text-ink-2">Report
            <select name="type" defaultValue={filter.type} className={FIELD}>
              <option value="">Any</option>
              {REPORT_TYPES.map((t) => <option key={t} value={t}>{REPORT_TYPE_LABEL[t]}</option>)}
            </select>
          </label>
          <label className="block text-xs text-ink-2">Sub-account
            <select name="fund" defaultValue={filter.fund} className={FIELD}>
              <option value="">Any</option>
              {funds.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </label>
          <label className="block text-xs text-ink-2">Month
            <select name="month" defaultValue={filter.month} className={FIELD}>
              <option value="">Any</option>
              {months.map((m) => <option key={m} value={m}>{monthLong(m)}</option>)}
            </select>
          </label>
          <div className="flex items-end gap-2 pb-0.5">
            <button type="submit" className="rounded-md border border-line px-3 py-1.5 text-sm hover:border-axis">Filter</button>
            {Object.values(filter).some(Boolean) && <Link href="/reports" className="text-sm text-ink-2 underline hover:text-ink">Clear</Link>}
          </div>
        </form>
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-sm">
            <thead className="text-xs text-ink-2">
              <tr className="border-b border-line">
                <th className="px-3 py-2 text-left font-medium">Report</th>
                <th className="px-3 py-2 text-left font-medium">Sub-account</th>
                <th className="px-3 py-2 text-left font-medium">Month</th>
                <th className="px-3 py-2 text-left font-medium">Saved</th>
                <th className="px-3 py-2 text-left font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {saved.map((r) => (
                <tr key={r.id} className="border-b border-line align-top last:border-0 hover:bg-page">
                  <td className="px-3 py-2"><Link href={`/reports/${r.id}`} className="hover:underline">{REPORT_TYPE_LABEL[r.type]}</Link></td>
                  <td className="px-3 py-2">{r.fund ? fundName(r.fund) : '—'}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{monthLong(r.month)}</td>
                  <td className="px-3 py-2 text-xs text-ink-2">{stamp(r.generatedAt, tz)}<div className="text-muted">{r.generatedBy}</div></td>
                  <td className="px-3 py-2 text-xs whitespace-nowrap">
                    {r.status === 'SUBMITTED' ? <><span aria-hidden className="text-good">✓</span> Submitted</> : STATUS_LABEL[r.status]}
                  </td>
                </tr>
              ))}
              {!saved.length && <tr><td colSpan={5} className="px-3 py-8 text-center text-ink-2">No saved reports{Object.values(filter).some(Boolean) ? ' match these filters' : ' yet'}.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
