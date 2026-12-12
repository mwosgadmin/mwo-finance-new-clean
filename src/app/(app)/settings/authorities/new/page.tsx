import Link from 'next/link';
import { getAuthorities } from '@/lib/dal/settings';
import { NewAuthorityForm } from '../../forms';

export default async function NewAuthorityPage() {
  const { funds, accounts, booksYear } = await getAuthorities();
  return (
    <div className="max-w-4xl space-y-5">
      <header>
        <Link href="/settings/authorities" className="text-xs text-ink-2 hover:underline">← ADAs &amp; ADLs</Link>
        <h1 className="mt-1 text-xl font-semibold">Add an authority</h1>
        <p className="mt-1 text-sm text-ink-2">
          An <strong className="font-medium">ADA</strong> is remitted into a Regular Fund account; an{' '}
          <strong className="font-medium">ADL</strong> is a claim on the VF Collection Fund. Add a line for each
          sub-account it funds — more lines can be added after saving.
        </p>
      </header>
      <NewAuthorityForm accounts={accounts} funds={funds} booksYear={booksYear} />
    </div>
  );
}
