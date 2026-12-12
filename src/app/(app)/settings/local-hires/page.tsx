import Link from 'next/link';
import { getBooks } from '@/lib/dal/books';
import { getCurrencyLabel } from '@/lib/dal/post';
import { requireAdmin } from '@/lib/dal/session';
import { getLocalHires } from '@/lib/dal/tracker';
import { localHireFunds, localHiresToCsv } from '@/lib/engine';
import { LocalHiresForm } from './local-hires-form';

export default async function LocalHiresPage() {
  await requireAdmin();
  const [hires, books, cur] = await Promise.all([getLocalHires(), getBooks(), getCurrencyLabel()]);
  const funds = localHireFunds(books);
  return (
    <div className="max-w-4xl space-y-5">
      <header>
        <Link href="/settings" className="text-xs text-ink-2 hover:underline">← Settings</Link>
        <h1 className="mt-1 text-xl font-semibold">Local hires</h1>
        <p className="text-sm text-muted">
          The payslip sheet: who is paid from each local hire sub-account ({funds.length ? funds.join(', ') : 'none yet — add one in Sub-accounts with the category Local hire'}), and what each is due a month in {cur}.
          Paste the sheet with its heading row, straight from the spreadsheet or as CSV. Saving replaces the whole list.
        </p>
      </header>
      <LocalHiresForm sheet={hires.length ? localHiresToCsv(hires) : ''} />
    </div>
  );
}
