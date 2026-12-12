import Link from 'next/link';
import { getTimeZone } from '@/lib/dal/post';
import { notFound } from 'next/navigation';
import { ReportDocument } from '@/components/reports/document';
import { getSavedReport } from '@/lib/dal/reports';
import { requireUser } from '@/lib/dal/session';
import { REPORT_TYPE_LABEL, reportChecks } from '@/lib/engine';
import { ReportChecks } from '@/components/reports/checks';
import { stamp } from '../../ledgers/history';
import { PrintButton, SubmitReportButton } from '../report-buttons';

export default async function SavedReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [user, report, tz] = await Promise.all([requireUser(), getSavedReport(id), getTimeZone()]);
  if (!report) notFound();

  return (
    <div className="space-y-4">
      <div className="max-w-6xl space-y-3 print:hidden">
        <Link href="/reports" className="text-xs text-ink-2 hover:underline">← Reports</Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">{REPORT_TYPE_LABEL[report.type]}</h1>
            <p className="text-sm text-muted">
              Saved by {report.generatedBy} on {stamp(report.generatedAt, tz)}
              {report.status === 'SUBMITTED' && report.submittedAt && <> · marked submitted by {report.submittedBy} on {stamp(report.submittedAt, tz)}</>}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PrintButton />
            {user.role === 'ADMIN' && report.status !== 'SUBMITTED' && <SubmitReportButton id={report.id} />}
          </div>
        </div>
        {report.status === 'SUBMITTED' && (
          <p className="text-sm"><span aria-hidden className="mr-1.5 text-good">✓</span>This is the submitted copy. Its figures stay as they were saved, even if the Ledger is corrected later.</p>
        )}
        {report.status === 'SUPERSEDED' && (
          <p className="text-sm"><span aria-hidden className="mr-1.5 text-muted">●</span>Superseded — a later copy of this report was marked as submitted.</p>
        )}
        <ReportChecks checks={reportChecks(report.snapshot)} />
      </div>
      <ReportDocument report={report.snapshot} names={report.params.names} />
    </div>
  );
}
