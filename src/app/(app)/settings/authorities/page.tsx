import Link from 'next/link';
import { firstParam, type SearchParams } from '@/components/ledger';
import { getAuthorities } from '@/lib/dal/settings';
import { formatCents } from '@/lib/engine/money';

const STATUS_TAG: Record<string, string> = {
  OPEN: 'bg-good-soft text-good',
  CLOSED: 'bg-sunken text-ink-2',
  SUPERSEDED: 'bg-sunken text-muted line-through',
};

export default async function AuthoritiesSettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const type = firstParam(sp.type).toUpperCase();
  const fund = firstParam(sp.fund);
  const showAll = firstParam(sp.all) === '1';
  const { list, funds, booksYear } = await getAuthorities();
  const rows = list.filter((a) =>
    (!type || a.type === type) &&
    (!fund || a.lines.some((l) => l.fund === fund)) &&
    (showAll || a.status === 'OPEN' || a.lines.some((l) => l.appliesCy >= booksYear)));
  const q = (over: Record<string, string>) => {
    const p = new URLSearchParams({ ...(type ? { type } : {}), ...(fund ? { fund } : {}), ...(showAll ? { all: '1' } : {}), ...over });
    for (const [k, v] of [...p]) if (!v) p.delete(k);
    return p.size ? `?${p}` : '';
  };

  return (
    <div className="max-w-7xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/settings" className="text-xs text-ink-2 hover:underline">← Settings</Link>
          <h1 className="mt-1 text-xl font-semibold">ADAs &amp; ADLs</h1>
          <p className="mt-1 text-sm text-ink-2">
            Each authority and its lines — how much goes to which sub-account, for which year. Figures are for {booksYear}, from the
            books as they stand.
          </p>
        </div>
        <Link href="/settings/authorities/new" className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-on-brand shadow-sm hover:opacity-90">Add authority</Link>
      </header>

      <nav className="flex flex-wrap items-center gap-2 text-sm" aria-label="Filter">
        {['', 'ADA', 'ADL'].map((t) => (
          <Link key={t || 'all'} href={`/settings/authorities${q({ type: t })}`} aria-current={type === t ? 'page' : undefined}
            className={`rounded-full border px-3 py-1 ${type === t ? 'border-ink bg-sunken font-medium' : 'border-line hover:border-axis'}`}>
            {t || 'All'}
          </Link>
        ))}
        <form className="flex items-center gap-2">
          {type && <input type="hidden" name="type" value={type} />}
          {showAll && <input type="hidden" name="all" value="1" />}
          <select name="fund" defaultValue={fund} aria-label="Sub-account" className="rounded-md border border-line bg-surface px-2 py-1 text-sm">
            <option value="">Any sub-account</option>
            {funds.map((f) => <option key={f.id} value={f.id}>{f.id}</option>)}
          </select>
          <button type="submit" className="rounded-md border border-line px-2 py-1 text-xs hover:border-axis">Filter</button>
        </form>
        <Link href={`/settings/authorities${q({ all: showAll ? '' : '1' })}`} className="ml-auto text-xs text-ink-2 underline hover:text-ink">
          {showAll ? `Only open or ${booksYear}` : 'Show closed and earlier years too'}
        </Link>
      </nav>

      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full text-sm">
          <thead className="bg-sunken text-[11px] tracking-wide text-ink-2 uppercase">
            <tr className="border-b border-line">
              <th className="px-3 py-2 text-left font-medium">Authority</th>
              <th className="px-3 py-2 text-left font-medium">Issued</th>
              <th className="px-3 py-2 text-left font-medium">Sub-account lines</th>
              <th className="px-3 py-2 text-right font-medium">Authorized</th>
              <th className="px-3 py-2 text-right font-medium">In scope</th>
              <th className="px-3 py-2 text-right font-medium">Withdrawn</th>
              <th className="px-3 py-2 text-right font-medium">Undrawn</th>
              <th className="px-3 py-2 text-right font-medium">Cash on hand</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => {
              const sum = (k: 'inScope' | 'withdrawn' | 'unwithdrawn' | 'cashOnHand') => a.figures.reduce((s, f) => s + f[k], 0);
              const undrawn = sum('unwithdrawn');
              const cash = sum('cashOnHand');
              return (
                <tr key={a.ref} className="border-b border-line/70 align-top last:border-0 even:bg-sunken/40 hover:bg-brand-soft/60">
                  <td className="px-3 py-2">
                    <Link href={`/settings/authorities/${encodeURIComponent(a.ref)}`} className="font-medium hover:underline">{a.ref}</Link>
                    <span className={`ml-1.5 rounded px-1.5 text-[10.5px] ${STATUS_TAG[a.status] ?? 'bg-sunken'}`}>{a.status.toLowerCase()}</span>
                    <div className="text-xs text-muted">{a.purpose || '—'}</div>
                  </td>
                  <td className="px-3 py-2 text-xs whitespace-nowrap">{a.dateIssued || <span className="text-muted">—</span>}</td>
                  <td className="px-3 py-2 text-xs text-ink-2">
                    {a.lines.length ? a.lines.map((l) => <div key={l.id}>{l.fund} · {l.appliesCy} · <span className="tabular">{formatCents(l.amount)}</span></div>) : <span className="text-muted">no lines</span>}
                  </td>
                  <td className="px-3 py-2 text-right tabular">{formatCents(a.authorized)}</td>
                  <td className="px-3 py-2 text-right tabular">{a.figures.length ? formatCents(sum('inScope')) : '—'}</td>
                  <td className="px-3 py-2 text-right tabular">{a.figures.length ? formatCents(sum('withdrawn')) : '—'}</td>
                  <td className={`px-3 py-2 text-right tabular ${undrawn < 0 ? 'text-critical' : ''}`}>{a.figures.length ? formatCents(undrawn) : '—'}</td>
                  <td className={`px-3 py-2 text-right tabular ${cash < -5 ? 'text-critical' : ''}`}>{a.figures.length ? formatCents(cash) : '—'}</td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={8} className="px-3 py-8 text-center text-ink-2">No authorities match.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">{rows.length} of {list.length} authorities. Red: overdrawn, or cash below zero beyond rounding.</p>
    </div>
  );
}
