import { getPostSettings } from '@/lib/dal/post';
import { postTitle } from '@/lib/post';
import { notFound } from 'next/navigation';
import { AuditPrintButton } from '@/components/audit-print';
import { AuditPrintHeader, AuditTabs } from '@/components/audit-tabs';
import { auditYear } from '@/lib/dal/audit';
import { getAuditBooks, getAuditOverview } from '@/lib/dal/books';
import { requireAuditView } from '@/lib/dal/session';
import { auditLines, auditRegister, auditYears } from '@/lib/engine';
import { usd } from '@/lib/format';

const TH = 'px-3 py-2 text-right font-medium';
const TD = 'px-3 py-2 text-right';
const KIND_LABEL: Record<string, string> = { OPENING: 'Brought forward', CREDIT: 'ADA / ADL', WITHDRAWAL: 'Withdrawal', LIQUIDATION: 'Expenses' };

export default async function AuditRegisterPage({
  params, searchParams,
}: { params: Promise<{ fund: string }>; searchParams: Promise<{ year?: string }> }) {
  await requireAuditView();
  const { fund } = await params;
  const { year: yearParam } = await searchParams;
  const [books, overview, post] = await Promise.all([getAuditBooks(), getAuditOverview(), getPostSettings()]);
  const id = decodeURIComponent(fund);
  const cards = overview.groups.flatMap((g) => g.cards).filter((c) => c.fund === id);
  if (!cards.length) notFound();

  const year = await auditYear(yearParam);
  const r = auditRegister(books, id, year);
  const lines = auditLines(overview.groups.flatMap((g) => g.cards));
  // the register's own years plus whatever else the ledger holds, so the dropdown is the same on every tab
  const years = [...new Set([...auditYears(books), ...r.yearsWithData, year])].sort();

  return (
    <div className="max-w-6xl space-y-5">
      <AuditPrintHeader
        post={postTitle(post)}
        title={`${r.name} — audit register`}
        lines={[`${id} · calendar year ${year}`, 'All amounts in USD · Regular Fund and VF Collection Fund pooled · expenses aggregated per liquidation month']}
      />

      <header className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
          <div>
            <h1 className="text-xl font-semibold">{r.name}</h1>
            <p className="text-sm text-muted">
              {id} · all amounts in USD · Regular Fund and VF Collection Fund pooled · expenses aggregated per liquidation month
            </p>
          </div>
          <AuditPrintButton />
        </div>
        <AuditTabs tabs={lines.map((l) => ({ fund: l.fund, name: l.name }))} active={id} year={year} years={years} />
      </header>

      <div className="audit-sheet overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full text-sm">
          <thead className="text-xs text-ink-2">
            <tr className="border-b border-line">
              <th className="px-3 py-2 text-left font-medium">Date</th>
              <th className="px-3 py-2 text-left font-medium">Reference</th>
              <th className={TH}>Received</th>
              <th className={TH}>Withdrawn</th>
              <th className={TH}>Liquidated</th>
              <th className={TH}>Cash on hand</th>
              <th className={TH}>Bank balance</th>
              <th className={TH}>Balance</th>
            </tr>
          </thead>
          <tbody className="tabular">
            {r.rows.map((row, i) => (
              <tr key={`${row.kind}-${row.date}-${i}`} className={`border-b border-line last:border-0 ${row.kind === 'LIQUIDATION' ? 'bg-sunken/50' : ''}`}>
                <td className="px-3 py-2 whitespace-nowrap">{row.date}</td>
                <td className="px-3 py-2">
                  {row.reference}
                  <span className="ml-2 text-xs text-muted">{KIND_LABEL[row.kind]}</span>
                </td>
                <td className={TD}>{row.received ? usd(row.received) : <span className="text-muted">—</span>}</td>
                <td className={TD}>{row.withdrawn ? usd(row.withdrawn) : <span className="text-muted">—</span>}</td>
                <td className={TD}>{row.liquidated ? usd(row.liquidated) : <span className="text-muted">—</span>}</td>
                <td className={`${TD} ${row.cashOnHand < 0 ? 'text-critical' : ''}`}>{usd(row.cashOnHand)}</td>
                <td className={`${TD} ${row.bank < 0 ? 'text-critical' : ''}`}>{usd(row.bank)}</td>
                <td className={`${TD} font-medium`}>{usd(row.balance)}</td>
              </tr>
            ))}
            {!r.rows.length && (
              <tr><td colSpan={8} className="px-3 py-8 text-center text-ink-2">The ledger holds nothing for this sub-account in {year}.</td></tr>
            )}
          </tbody>
          {r.rows.length > 0 && (
            <tfoot className="tabular font-medium">
              <tr className="border-t border-line">
                <td className="px-3 py-2" colSpan={2}>Total for {year}</td>
                <td className={TD}>{usd(r.totals.received)}</td>
                <td className={TD}>{usd(r.totals.withdrawn)}</td>
                <td className={TD}>{usd(r.totals.liquidated)}</td>
                <td className={TD}>{usd(r.ending.cashOnHand)}</td>
                <td className={TD}>{usd(r.ending.bank)}</td>
                <td className={TD}>{usd(r.ending.balance)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <p className="audit-note text-xs text-muted">
        Withdrawn moves money from the bank to cash on hand, so it is not a cost. Bank balance is what the
        sub-account&apos;s authorities have not yet paid out: received, less withdrawn, less anything paid straight from
        the bank. Each line&apos;s USD comes from the cash lot that funded it, so a fully spent lot ties exactly and
        there is no FX rounding to carry. Cash lent to another sub-account is still counted here as this
        sub-account&apos;s own, so while a loan is outstanding this is the authority drawn and not yet liquidated
        rather than the cash physically held.
      </p>
    </div>
  );
}
