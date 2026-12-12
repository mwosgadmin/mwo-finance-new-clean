import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { LedgerTabs } from '@/components/ledger';
import { getBooks } from '@/lib/dal/books';
import { getEntryRecord } from '@/lib/dal/entries';
import { requireUser } from '@/lib/dal/session';
import { getPayors } from '@/lib/dal/tracker';
import { updateEntryAction } from '../../actions';
import { EntryForm } from '../../entry-form';
import { entryFormOptions } from '../../form-options';

export default async function EditEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const id = decodeURIComponent((await params).id);
  const [user, books, record, payors] = await Promise.all([requireUser(), getBooks(), getEntryRecord(id), getPayors()]);
  const entry = books.entries.find((e) => e.id === id);
  if (!entry || !record) notFound();
  const back = `/ledgers/${encodeURIComponent(id)}`;
  if (!record.permissions.canEdit) redirect(back);

  return (
    <div className="max-w-4xl space-y-5">
      <header className="space-y-3">
        <LedgerTabs active="transactions" />
        <div>
          <Link href={back} className="text-xs text-ink-2 hover:underline">← {id}</Link>
          <h1 className="mt-1 text-xl font-semibold">Edit {id}</h1>
          {record.permissions.reasonRequired && (
            <p className="text-sm text-ink-2">This entry is posted. Your change, with the figures before and after and your reason, is kept in its history.</p>
          )}
        </div>
      </header>
      <EntryForm
        mode="edit"
        isAdmin={user.role === 'ADMIN'}
        reasonRequired={record.permissions.reasonRequired}
        initial={entry}
        options={entryFormOptions(books, entry.stmtLineId, payors)}
        action={updateEntryAction}
        cancelHref={back}
      />
    </div>
  );
}
