import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getAuthority } from '@/lib/dal/settings';
import { formatCents } from '@/lib/engine/money';
import { AddLineForm, EditAuthorityForm, LineRow } from '../../forms';

export default async function AuthorityDetailPage({
  params, searchParams,
}: { params: Promise<{ ref: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ref = decodeURIComponent((await params).ref);
  const a = await getAuthority(ref);
  if (!a) notFound();
  const onLines = a.lines.reduce((s, l) => s + l.amount, 0);
  const postedParam = (await searchParams).posted;
  const posted = (typeof postedParam === 'string' ? postedParam : '').split(',').map((s) => s.trim()).filter(Boolean);

  return (
    <div className="max-w-6xl space-y-5">
      {/* the remittance and its variance, just posted from the form that created this authority */}
      {posted.length > 0 && (
        <div className="rounded-lg border border-good/40 bg-good-soft px-4 py-3 text-sm">
          <p className="font-medium">
            Posted to the Ledger: the remittance{posted.length > 1 ? ' and its variance' : ''}.
          </p>
          <p className="mt-1 text-ink-2">
            {posted.map((id, i) => (
              <span key={id}>
                {i > 0 && ' · '}
                <Link href={`/ledgers/${encodeURIComponent(id)}`} className="underline hover:text-ink">{id}</Link>
              </span>
            ))}
          </p>
        </div>
      )}
      <header>
        <Link href="/settings/authorities" className="text-xs text-ink-2 hover:underline">← ADAs &amp; ADLs</Link>
        <h1 className="mt-1 text-xl font-semibold">{a.ref} <span className="text-sm font-normal text-muted">· {a.type} · {a.status.toLowerCase()}</span></h1>
        <p className="mt-1 text-sm text-ink-2">
          {a.usedBy > 0
            ? `${a.usedBy} ledger ${a.usedBy === 1 ? 'row names' : 'rows name'} this authority — changing its amounts or lines moves balances and reports, so each change asks why.`
            : 'No ledger row names this authority yet.'}
        </p>
      </header>

      {a.figures.length > 0 && (
        <section className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-sm">
            <caption className="px-3 pt-3 text-left text-xs font-medium text-ink-2">{a.booksYear}, from the books as they stand</caption>
            <thead className="text-[11px] tracking-wide text-ink-2 uppercase">
              <tr className="border-b border-line">
                <th className="px-3 py-2 text-left font-medium">Sub-account</th>
                <th className="px-3 py-2 text-right font-medium">In scope</th>
                <th className="px-3 py-2 text-right font-medium">Withdrawn</th>
                <th className="px-3 py-2 text-right font-medium">Spent</th>
                <th className="px-3 py-2 text-right font-medium">Undrawn</th>
                <th className="px-3 py-2 text-right font-medium">Cash on hand</th>
              </tr>
            </thead>
            <tbody>
              {a.figures.map((f) => (
                <tr key={f.fund} className="border-b border-line/70 last:border-0">
                  <td className="px-3 py-2">{f.fund}</td>
                  <td className="px-3 py-2 text-right tabular">{formatCents(f.inScope)}</td>
                  <td className="px-3 py-2 text-right tabular">{formatCents(f.withdrawn)}</td>
                  <td className="px-3 py-2 text-right tabular">{formatCents(f.spent)}</td>
                  <td className={`px-3 py-2 text-right tabular ${f.unwithdrawn < 0 ? 'text-critical' : ''}`}>{formatCents(f.unwithdrawn)}</td>
                  <td className={`px-3 py-2 text-right tabular ${f.cashOnHand < -5 ? 'text-critical' : ''}`}>{formatCents(f.cashOnHand)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Details</h2>
        <EditAuthorityForm authority={a} accounts={a.accounts} funds={a.funds} />
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Lines <span className="font-normal text-muted">· {formatCents(onLines)} of {formatCents(a.authorized)} authorized</span></h2>
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-sm">
            <thead className="bg-sunken text-[11px] tracking-wide text-ink-2 uppercase">
              <tr className="border-b border-line text-left">
                <th className="w-20 px-3 py-2 font-medium">Line</th>
                <th className="px-3 py-2 font-medium">Sub-account · amount (USD) · applies to year · reason</th>
              </tr>
            </thead>
            <tbody>
              {a.lines.map((l) => <LineRow key={l.id} line={l} funds={a.funds} />)}
              {!a.lines.length && <tr><td colSpan={2} className="px-3 py-4 text-center text-ink-2">No lines yet.</td></tr>}
            </tbody>
          </table>
          <AddLineForm refId={a.ref} funds={a.funds} booksYear={a.booksYear} />
        </div>
        <p className="text-xs text-muted">
          Only lines for {a.booksYear} or later count in this year&apos;s figures; money drawn or spent earlier is in the opening balances.
        </p>
      </section>
    </div>
  );
}
