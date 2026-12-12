import Link from 'next/link';
import { accountLabeller, FilterSelect, firstParam, LedgerTabs, Money, Pager, type SearchParams } from '@/components/ledger';
import { getBooks } from '@/lib/dal/books';
import { requireUser } from '@/lib/dal/session';
import { statementMatches, type MatchState } from '@/lib/engine';
import { monthLong, usd } from '@/lib/format';

const PAGE_SIZE = 100;

const STATE: Record<MatchState, { icon: string; className: string; label: string }> = {
  MATCHED: { icon: '✓', className: 'text-good', label: 'Posted' },
  DIFFERENCE: { icon: '⚠', className: 'text-critical', label: 'Difference' },
  UNMATCHED: { icon: '●', className: 'text-critical', label: 'Not posted' },
};

export default async function StatementsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const filter = { account: firstParam(sp.account), month: firstParam(sp.month), state: firstParam(sp.state) };
  const [books, user] = await Promise.all([getBooks(), requireUser()]);
  const accountLabel = accountLabeller(books.accounts, '');
  const isAdmin = user.role === 'ADMIN';
  const all = statementMatches(books, { account: filter.account, month: filter.month });
  const rows = filter.state ? all.filter((m) => m.state === filter.state) : all;
  const counts = { MATCHED: 0, DIFFERENCE: 0, UNMATCHED: 0 } as Record<MatchState, number>;
  for (const m of all) counts[m.state] += 1;
  const months = [...new Set(books.statements.map((s) => s.date.slice(0, 7)))].sort().reverse();
  const accounts = [...new Set(books.statements.map((s) => s.account))].sort();

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number(firstParam(sp.page)) || 1));
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pageHref = (p: number) => {
    const q = new URLSearchParams(Object.entries(filter).filter(([, v]) => v));
    if (p > 1) q.set('page', String(p));
    return q.size ? `/ledgers/statements?${q}` : '/ledgers/statements';
  };
  const filtered = Object.values(filter).some(Boolean);

  return (
    <div className="max-w-7xl space-y-5">
      <header className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">Ledgers</h1>
            <p className="text-sm text-muted">Bank statement lines and the Ledger entries that post them · USD</p>
          </div>
          {user.role !== 'VIEWER' && <Link href="/ledgers/statements/new" className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-on-brand shadow-sm hover:opacity-90">Add statement line</Link>}
        </div>
        <LedgerTabs active="statements" />
      </header>

      <form className="grid gap-3 rounded-lg border border-line bg-surface p-3 sm:grid-cols-2 lg:grid-cols-4">
        <FilterSelect name="account" label="Account" value={filter.account} options={accounts.map((a) => [a, accountLabel(a)])} />
        <FilterSelect name="month" label="Statement month" value={filter.month} options={months.map((m) => [m, monthLong(m)])} />
        <FilterSelect name="state" label="Matching" value={filter.state} options={(Object.keys(STATE) as MatchState[]).map((s) => [s, STATE[s].label])} />
        <div className="flex items-end gap-2 pb-0.5">
          <button type="submit" className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-on-brand shadow-sm hover:opacity-90">Apply</button>
          {filtered && <Link href="/ledgers/statements" className="text-sm text-ink-2 underline hover:text-ink">Clear</Link>}
        </div>
      </form>

      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 text-sm">
        <p className="flex flex-wrap gap-x-4 text-ink-2">
          <span>{all.length} {all.length === 1 ? 'line' : 'lines'}</span>
          {(Object.keys(STATE) as MatchState[]).map((s) => (
            <span key={s}><span aria-hidden className={STATE[s].className}>{STATE[s].icon}</span> {STATE[s].label} {counts[s]}</span>
          ))}
        </p>
        <Pager page={page} pages={pages} href={pageHref} />
      </div>

      <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-sunken text-[11px] tracking-wide text-ink-2 uppercase">
            <tr className="border-b border-line">
              <th className="px-3 py-2 text-left font-medium">Date</th>
              <th className="px-3 py-2 text-left font-medium">Account</th>
              <th className="px-3 py-2 text-left font-medium">Description</th>
              <th className="px-3 py-2 text-right font-medium">Debit</th>
              <th className="px-3 py-2 text-right font-medium">Credit</th>
              <th className="px-3 py-2 text-right font-medium">Balance</th>
              <th className="px-3 py-2 text-left font-medium">Posted by</th>
              <th className="px-3 py-2 text-left font-medium">Matching</th>
            </tr>
          </thead>
          <tbody className="tabular">
            {shown.map((m) => {
              const s = STATE[m.state];
              return (
                <tr
                  key={m.line.id}
                  className="border-b border-line/70 align-top transition-colors last:border-0 even:bg-sunken/60 hover:bg-brand-soft/70"
                  style={m.state === 'MATCHED' ? undefined : { boxShadow: 'inset 3px 0 0 var(--critical)' }}
                >
                  <td className="px-3 py-2 whitespace-nowrap">{m.line.date}</td>
                  <td className="px-3 py-2 text-xs whitespace-nowrap">{m.line.account}</td>
                  <td className="max-w-sm px-3 py-2 font-sans">
                    <span className="line-clamp-2" title={m.line.description}>{m.line.description}</span>
                    {m.line.isSplit && <span className="text-xs text-muted">split line</span>}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">{m.line.debit ? usd(m.line.debit) : ''}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">{m.line.credit ? usd(m.line.credit) : ''}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap text-ink-2">{m.line.runningBalance !== null ? usd(m.line.runningBalance) : ''}</td>
                  <td className="px-3 py-2 text-xs">
                    {m.entries.slice(0, 3).map((e) => (
                      <Link key={e.id} href={`/ledgers/${encodeURIComponent(e.id)}`} className="block whitespace-nowrap hover:underline">{e.id}</Link>
                    ))}
                    {m.entries.length > 3 && (
                      <Link href={`/ledgers/${encodeURIComponent(m.entries[3].id)}`} className="text-muted hover:underline">and {m.entries.length - 3} more</Link>
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs whitespace-nowrap">
                    <span aria-hidden className={s.className}>{s.icon}</span> {s.label}
                    {m.state === 'DIFFERENCE' && <div className="text-muted">off by <Money cents={m.posted - m.amount} /></div>}
                    <div className="mt-1 flex gap-3 font-sans">
                      {m.state !== 'MATCHED' && <Link href={`/ledgers/new?stmt=${encodeURIComponent(m.line.id)}`} className="underline hover:text-ink">Post it</Link>}
                      {isAdmin && <Link href={`/ledgers/statements/${encodeURIComponent(m.line.id)}/edit`} className="text-ink-2 underline hover:text-ink">Edit</Link>}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!shown.length && (
              <tr><td colSpan={8} className="px-3 py-8 text-center font-sans text-ink-2">No statement lines match these filters.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Pager page={page} pages={pages} href={pageHref} />
    </div>
  );
}
