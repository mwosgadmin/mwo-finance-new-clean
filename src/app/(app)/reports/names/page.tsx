import Link from 'next/link';
import { getReportNames } from '@/lib/dal/reports';
import { requireAdmin } from '@/lib/dal/session';
import { ReportNamesForm } from '../report-buttons';

export default async function ReportNamesPage() {
  await requireAdmin();
  const names = await getReportNames();
  return (
    <div className="max-w-4xl space-y-5">
      <header>
        <Link href="/reports" className="text-xs text-ink-2 hover:underline">← Reports</Link>
        <h1 className="mt-1 text-xl font-semibold">Names on reports</h1>
        <p className="text-sm text-muted">These are the signatories and headers printed on reports — separate from who can sign in to the app.</p>
      </header>
      <ReportNamesForm names={names} />
    </div>
  );
}
