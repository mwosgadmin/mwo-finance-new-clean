import Link from 'next/link';
import { REPORT_TYPE_LABEL, type ReportCheck, type ReportSnapshot } from '@/lib/engine';
import type { ReportNames } from '@/lib/reportNames';
import { PrintButton } from '@/components/print-button';
import { ReportChecks } from './checks';
import { ReportDocument } from './document';

/** A report on screen: its title, buttons and checks above the paper. Only the paper prints. */
export function ReportFrame({ report, names, checks, subtitle, actions, notices }: {
  report: ReportSnapshot;
  names: ReportNames;
  checks: ReportCheck[];
  subtitle: React.ReactNode;
  /** buttons beside Print */
  actions?: React.ReactNode;
  /** notes between the title and the checks */
  notices?: React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      <div className="max-w-6xl space-y-3 print:hidden">
        <Link href="/reports" className="text-xs text-ink-2 hover:underline">← Reports</Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">{REPORT_TYPE_LABEL[report.type]}</h1>
            <p className="text-sm text-muted">{subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PrintButton />
            {actions}
          </div>
        </div>
        {notices}
        <ReportChecks checks={checks} />
      </div>
      <ReportDocument report={report} names={names} />
    </div>
  );
}
