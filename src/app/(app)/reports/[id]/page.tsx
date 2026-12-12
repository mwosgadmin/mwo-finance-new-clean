import { getTimeZone } from '@/lib/dal/post';
import { notFound } from 'next/navigation';
import { ReportFrame } from '@/components/reports/frame';
import { getSavedReport } from '@/lib/dal/reports';
import { requireUser } from '@/lib/dal/session';
import { reportChecks } from '@/lib/engine';
import { stamp } from '../../ledgers/history';
import { SubmitReportButton } from '../report-buttons';

export default async function SavedReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [user, report, tz] = await Promise.all([requireUser(), getSavedReport(id), getTimeZone()]);
  if (!report) notFound();

  return (
    <ReportFrame
      report={report.snapshot}
      names={report.params.names}
      checks={reportChecks(report.snapshot)}
      subtitle={<>
        Saved by {report.generatedBy} on {stamp(report.generatedAt, tz)}
        {report.status === 'SUBMITTED' && report.submittedAt && <> · marked submitted by {report.submittedBy} on {stamp(report.submittedAt, tz)}</>}
      </>}
      actions={user.role === 'ADMIN' && report.status !== 'SUBMITTED' && <SubmitReportButton id={report.id} />}
      notices={<>
        {report.status === 'SUBMITTED' && (
          <p className="text-sm"><span aria-hidden className="mr-1.5 text-good">✓</span>This is the submitted copy. Its figures stay as they were saved, even if the Ledger is corrected later.</p>
        )}
        {report.status === 'SUPERSEDED' && (
          <p className="text-sm"><span aria-hidden className="mr-1.5 text-muted">●</span>Superseded — a later copy of this report was marked as submitted.</p>
        )}
      </>}
    />
  );
}
