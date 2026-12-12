import Link from 'next/link';
import { requireAdmin } from '@/lib/dal/session';

export default async function BackupPage() {
  await requireAdmin();
  return (
    <div className="max-w-3xl space-y-5">
      <header>
        <Link href="/settings" className="text-xs text-ink-2 hover:underline">← Settings</Link>
        <h1 className="mt-1 text-xl font-semibold">Save data</h1>
        <p className="mt-1 text-sm text-ink-2">
          One file with everything: every ledger entry and bank statement line, the ADAs and ADLs and their lines, sub-accounts,
          accounts, saved reports, the names on reports, the user list, payors and the full change history.
        </p>
      </header>
      <div className="space-y-3 rounded-lg border border-line bg-surface p-4">
        {/* a plain link to a download route: the browser saves the file itself */}
        <a href="/settings/backup/download" className="inline-block rounded-md bg-brand px-4 py-2 text-sm font-semibold text-on-brand shadow-sm hover:opacity-90">
          Download backup
        </a>
        <ul className="list-disc space-y-1 pl-5 text-xs text-ink-2">
          <li>Download one before closing a year, and after any large correction.</li>
          <li>The file holds OFW beneficiaries&apos; names and staff email addresses. Keep it on an office drive, not a personal device, and do not email it.</li>
          <li>It is a JSON file named with the date and time it was made (the post&rsquo;s time zone, set in Post &amp; currency).</li>
        </ul>
      </div>
    </div>
  );
}
