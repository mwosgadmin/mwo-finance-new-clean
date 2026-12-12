import { getPostSettings } from '@/lib/dal/post';
import { postTitle } from '@/lib/post';
import { AuditPrintButton } from '@/components/audit-print';
import { AuditPrintHeader, AuditTabs } from '@/components/audit-tabs';
import { auditYear } from '@/lib/dal/audit';
import { getAuditBooks, getAuditOverview } from '@/lib/dal/books';
import { requireAuditView } from '@/lib/dal/session';
import { auditLines, auditYears, type AuditLine } from '@/lib/engine';
import { usd } from '@/lib/format';

const TH = 'px-4 py-2 text-right font-medium';
const TD = 'px-4 py-2 text-right';

export default async function AuditSummaryPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  await requireAuditView();
  const [{ year: param }, o, books, post] = await Promise.all([searchParams, getAuditOverview(), getAuditBooks(), getPostSettings()]);
  const year = await auditYear(param);
  const lines = auditLines(o.groups.flatMap((g) => g.cards));
  const years = [...new Set([...auditYears(books), year])].sort();
  const total = (k: keyof Omit<AuditLine, 'fund' | 'name' | 'authorityType'>) => lines.reduce((a, l) => a + l[k], 0);

  return (
    <div className="max-w-6xl space-y-5">
      <AuditPrintHeader
        post={postTitle(post)}
        title="Audit summary"
        lines={[`Calendar year ${year}`, 'All amounts in USD · Regular Fund and VF Collection Fund pooled per sub-account']}
      />

      <header className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
          <div>
            <h1 className="text-xl font-semibold">Audit</h1>
            <p className="text-sm text-muted">
              Summary of every sub-account · all amounts in USD · Regular Fund and VF Collection Fund pooled per sub-account
            </p>
          </div>
          <AuditPrintButton />
        </div>
        <AuditTabs tabs={lines.map((l) => ({ fund: l.fund, name: l.name }))} active="summary" year={year} years={years} />
      </header>

      <div className="audit-sheet overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full text-sm">
          <thead className="text-xs text-ink-2">
            <tr className="border-b border-line">
              <th className="px-4 py-2 text-left font-medium">Sub-account</th>
              <th className={TH}>Total authority</th>
              <th className={TH}>Withdrawn</th>
              <th className={TH} title="Payments from cash or direct from the bank, less refunds">Liquidated</th>
              <th className={TH}>Cash on hand</th>
              <th className={TH}>Bank balance</th>
              <th className={TH}>Balance</th>
            </tr>
          </thead>
          <tbody className="tabular">
            {lines.map((l) => (
              <tr key={l.fund} className="border-b border-line last:border-0 hover:bg-page">
                <td className="px-4 py-2">
                  {l.name}
                  {l.authorityType && <span className="ml-2 text-xs text-muted">{l.authorityType}</span>}
                </td>
                <td className={TD}>{usd(l.totalAuthority)}</td>
                <td className={TD}>{usd(l.withdrawn)}</td>
                <td className={TD}>{usd(l.utilized)}</td>
                <td className={TD}>{usd(l.cashOnHand)}</td>
                <td className={TD}>{usd(l.bank)}</td>
                <td className={`${TD} font-medium`}>{usd(l.balance)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="tabular font-medium">
            <tr className="border-t border-line">
              <td className="px-4 py-2">Total</td>
              <td className={TD}>{usd(total('totalAuthority'))}</td>
              <td className={TD}>{usd(total('withdrawn'))}</td>
              <td className={TD}>{usd(total('utilized'))}</td>
              <td className={TD}>{usd(total('cashOnHand'))}</td>
              <td className={TD}>{usd(total('bank'))}</td>
              <td className={TD}>{usd(total('balance'))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
