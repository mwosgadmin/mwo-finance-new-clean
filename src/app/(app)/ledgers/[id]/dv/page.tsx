import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getBooks } from '@/lib/dal/books';
import { getCurrencyLabel } from '@/lib/dal/post';
import { getReportNames } from '@/lib/dal/reports';
import { afClassificationLabel, dvFor, reportKind, trackerConfig } from '@/lib/engine';
import { preparedByFor } from '@/lib/reportNames';
import { DvSheet } from './dv-sheet';

/**
 * Disbursement Voucher for one payment, whichever sub-account disbursed it. It lives under the entry because the
 * voucher belongs to the entry, not to a tracker page.
 */
export default async function DisbursementVoucherPage({ params }: { params: Promise<{ id: string }> }) {
  const id = decodeURIComponent((await params).id);
  const [books, names, cur] = await Promise.all([getBooks(), getReportNames(), getCurrencyLabel()]);
  const e = books.entries.find((x) => x.id === id);
  if (!e) notFound();
  const dv = dvFor(e);
  if (!dv) notFound();

  // 'AF' prints the AKSYON classification in place of a UACS code; everything else prints the code, and the
  // prepared-by names already fall back to the MOOE pair for any kind that is not AF
  const kind = reportKind(books, dv.fund);
  const u = books.uacs.find((x) => x.id === e.uacsId);
  const paidFromLocalCash = e.fromAccount === 'COH-LOCAL';
  const amount = paidFromLocalCash ? { cents: e.local ?? 0, currency: cur } : { cents: e.usd, currency: 'USD' };
  const fundName = books.funds.find((f) => f.id === dv.fund)?.name ?? dv.fund;
  const tracker = trackerConfig(books, dv.fund);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs print:hidden">
        <Link href={`/ledgers/${encodeURIComponent(e.id)}`} className="text-ink-2 hover:underline">← {e.id}</Link>
        {/* the sub-account's own page when it has one, so the tracker flow still reads the way it did */}
        {tracker && <Link href={tracker.path} className="text-ink-2 hover:underline">{tracker.title}</Link>}
        <span className="text-muted">{fundName}</span>
      </div>
      <DvSheet
        voucher={{
          id: e.id, date: e.date, payee: e.payee, orNo: e.orNo, particulars: e.particulars, amount: amount.cents, currency: amount.currency,
          // AKSYON Fund columns (AF-01…AF-08) are not UACS object codes: print the classification, no code
          ...(kind === 'AF'
            ? { accountTitle: afClassificationLabel(e) || u?.name || '', uacsCode: '' }
            : { accountTitle: u?.name ?? '', uacsCode: u?.code ?? '' }),
          draft: e.status !== 'POSTED',
        }}
        supervisor={preparedByFor(names, kind)}
        agencyHead={{ name: names.accountableOfficer, designation: names.officerDesignation }}
      />
    </div>
  );
}
