import Link from 'next/link';
import { SourceTag } from '@/components/overview';
import { getOverview } from '@/lib/dal/books';
import { FUND_SOURCE_LABEL, type OverviewCard } from '@/lib/engine';
import { percentOf, usd } from '@/lib/format';

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const bySource = view !== 'sub-account';
  const o = await getOverview();
  const cards = o.groups.flatMap((g) => g.cards);

  const groups = bySource
    ? (['REGULAR', 'VF'] as const).map((s) => ({ key: s, title: FUND_SOURCE_LABEL[s], cards: cards.filter((c) => c.source === s) }))
    : [{ key: 'all', title: 'All sub-accounts', cards: [...cards].sort((a, b) => a.name.localeCompare(b.name)) }];

  return (
    <div className="max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Accounts</h1>
          <p className="text-sm text-muted">All amounts in USD</p>
        </div>
        <div className="flex rounded-md border border-line text-sm" role="group" aria-label="View">
          <Link href="/accounts" aria-current={bySource ? 'page' : undefined} className={`px-3 py-1.5 ${bySource ? 'bg-surface font-medium' : 'text-ink-2'}`}>Per fund source</Link>
          <Link href="/accounts?view=sub-account" aria-current={!bySource ? 'page' : undefined} className={`border-l border-line px-3 py-1.5 ${!bySource ? 'bg-surface font-medium' : 'text-ink-2'}`}>Per sub-account</Link>
        </div>
      </header>

      {groups.map((g) => (
        <section key={g.key} className="space-y-2">
          <h2 className="text-base font-semibold">{g.title}</h2>
          <AccountsTable cards={g.cards} showSource={!bySource} />
        </section>
      ))}
    </div>
  );
}

function AccountsTable({ cards, showSource }: { cards: OverviewCard[]; showSource: boolean }) {
  const total = (k: keyof Pick<OverviewCard, 'allInBalance' | 'notWithdrawn' | 'availableForUtilization' | 'overdrawn' | 'totalAuthority' | 'spent'>) =>
    cards.reduce((a, c) => a + c[k], 0);
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface">
      <table className="w-full text-sm">
        <thead className="text-xs text-ink-2">
          <tr className="border-b border-line">
            <th className="px-4 py-2 text-left font-medium">Sub-account</th>
            {showSource && <th className="px-4 py-2 text-left font-medium">Source</th>}
            <th className="px-4 py-2 text-right font-medium">All-in balance</th>
            <th className="px-4 py-2 text-right font-medium">Not yet withdrawn</th>
            <th className="px-4 py-2 text-right font-medium">Available</th>
            <th className="px-4 py-2 text-right font-medium">Overdrawn</th>
            <th className="px-4 py-2 text-right font-medium">Total authority</th>
            <th className="px-4 py-2 text-right font-medium" title="Spent under the authorities: payments from cash or bank, less refunds">Utilized</th>
            <th className="px-4 py-2 text-right font-medium" title="Utilized as a share of the total authority">% utilized</th>
          </tr>
        </thead>
        <tbody className="tabular">
          {cards.map((c) => (
            <tr key={`${c.fund}-${c.source}`} className="border-b border-line last:border-0 hover:bg-page">
              <td className="px-4 py-2">
                <Link href={`/accounts/${encodeURIComponent(c.fund)}?source=${c.source}`} className="hover:underline">{c.name}</Link>
                <span className="ml-2 text-xs text-muted">{c.authorityType ?? 'Others'}</span>
              </td>
              {showSource && <td className="px-4 py-2"><SourceTag source={c.source} /></td>}
              <td className="px-4 py-2 text-right">{usd(c.allInBalance)}</td>
              <td className="px-4 py-2 text-right">{usd(c.notWithdrawn)}</td>
              <td className="px-4 py-2 text-right">{usd(c.availableForUtilization)}</td>
              <td className="px-4 py-2 text-right">{c.overdrawn ? usd(c.overdrawn) : '—'}</td>
              <td className="px-4 py-2 text-right">{usd(c.totalAuthority)}</td>
              <td className="px-4 py-2 text-right">{c.spent || c.totalAuthority ? usd(c.spent) : '—'}</td>
              <td className="px-4 py-2 text-right">{percentOf(c.spent, c.totalAuthority)}</td>
            </tr>
          ))}
        </tbody>
        {!showSource && cards.length > 1 && (
          <tfoot className="tabular font-medium">
            <tr className="border-t border-line">
              <td className="px-4 py-2">Total</td>
              <td className="px-4 py-2 text-right">{usd(total('allInBalance'))}</td>
              <td className="px-4 py-2 text-right">{usd(total('notWithdrawn'))}</td>
              <td className="px-4 py-2 text-right">{usd(total('availableForUtilization'))}</td>
              <td className="px-4 py-2 text-right">{usd(total('overdrawn'))}</td>
              <td className="px-4 py-2 text-right">{usd(total('totalAuthority'))}</td>
              <td className="px-4 py-2 text-right">{usd(total('spent'))}</td>
              <td className="px-4 py-2 text-right">{percentOf(total('spent'), total('totalAuthority'))}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
