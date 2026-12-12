import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FundCard } from '@/components/overview';
import { getOverview } from '@/lib/dal/books';
import { usd } from '@/lib/format';

export default async function SubAccountPage({ params }: { params: Promise<{ fund: string }> }) {
  const { fund } = await params;
  const o = await getOverview();
  const cards = o.groups.flatMap((g) => g.cards).filter((c) => c.fund === decodeURIComponent(fund));
  if (!cards.length) notFound();

  return (
    <div className="max-w-6xl space-y-6">
      <header>
        <Link href="/accounts" className="text-xs text-ink-2 hover:underline">← Accounts</Link>
        <h1 className="mt-1 text-xl font-semibold">{cards[0].name}</h1>
        <p className="text-sm text-muted">{cards[0].fund} · amounts in USD unless marked {cards[0].currency}</p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => <FundCard key={c.source} card={c} />)}
      </div>

      {cards.map((c) => c.authorities.length > 0 && (
        <section key={c.source} className="space-y-2">
          <h2 className="text-base font-semibold">{c.authorityType === 'ADA' ? 'ADAs' : 'ADLs'} this year</h2>
          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full text-sm">
              <thead className="text-xs text-ink-2">
                <tr className="border-b border-line">
                  <th className="px-4 py-2 text-left font-medium">Authority</th>
                  <th className="px-4 py-2 text-left font-medium">Purpose</th>
                  <th className="px-4 py-2 text-left font-medium">Status</th>
                  <th className="px-4 py-2 text-right font-medium">In scope</th>
                  <th className="px-4 py-2 text-right font-medium">Spent</th>
                  <th className="px-4 py-2 text-right font-medium">Not yet withdrawn</th>
                  <th className="px-4 py-2 text-right font-medium">Cash on hand</th>
                </tr>
              </thead>
              <tbody className="tabular">
                {c.authorities.map((a) => (
                  <tr key={a.ref} className="border-b border-line last:border-0">
                    <td className="px-4 py-2 whitespace-nowrap">{a.ref}</td>
                    <td className="px-4 py-2 text-ink-2">{a.purpose}</td>
                    <td className="px-4 py-2 text-xs whitespace-nowrap text-ink-2">{a.closedReason === 'FULLY_WITHDRAWN' ? 'CLOSED · fully withdrawn' : a.status}</td>
                    <td className="px-4 py-2 text-right">{usd(a.inScope)}</td>
                    <td className="px-4 py-2 text-right">{usd(a.spent)}</td>
                    <td className="px-4 py-2 text-right">{usd(a.unwithdrawn)}</td>
                    <td className="px-4 py-2 text-right">{usd(a.cashOnHand)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
