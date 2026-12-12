import Link from 'next/link';
import { requireAdmin } from '@/lib/dal/session';
import { getPayors } from '@/lib/dal/tracker';
import { PayorsForm } from './payors-form';

export default async function PayorsPage() {
  await requireAdmin();
  const payors = await getPayors();
  return (
    <div className="max-w-2xl space-y-5">
      <header>
        <Link href="/settings" className="text-xs text-ink-2 hover:underline">← Settings</Link>
        <h1 className="mt-1 text-xl font-semibold">Payor list</h1>
        <p className="text-sm text-muted">People who may pay an office expense personally and be paid back. One name per line, in the order to show.</p>
      </header>
      <PayorsForm names={payors} />
    </div>
  );
}
