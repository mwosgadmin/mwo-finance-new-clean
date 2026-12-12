import { accountLabeller } from '@/components/ledger';
import { bankAccounts } from '@/lib/engine';
import Link from 'next/link';
import { getTimeZone } from '@/lib/dal/post';
import { notFound } from 'next/navigation';
import { LedgerTabs } from '@/components/ledger';
import { getBooks } from '@/lib/dal/books';
import { getStatementForEdit } from '@/lib/dal/entries';
import { HistoryList } from '../../../history';
import { updateStatementAction } from '../../../actions';
import { StatementForm } from '../../../statement-form';

export default async function EditStatementLinePage({ params }: { params: Promise<{ id: string }> }) {
  const id = decodeURIComponent((await params).id);
  const [found, books, tz] = await Promise.all([getStatementForEdit(id), getBooks(), getTimeZone()]);
  if (!found) notFound();
  const back = `/ledgers/statements?account=${found.line.account}&month=${found.line.date.slice(0, 7)}`;

  return (
    <div className="max-w-4xl space-y-5">
      <header className="space-y-3">
        <LedgerTabs active="statements" />
        <div>
          <Link href={back} className="text-xs text-ink-2 hover:underline">← Bank statements</Link>
          <h1 className="mt-1 text-xl font-semibold">Edit statement line {id}</h1>
        </div>
      </header>
      <StatementForm
        mode="edit"
        initial={found.line}
        funds={books.funds.map((f) => ({ id: f.id, name: f.name })).sort((a, b) => a.name.localeCompare(b.name))}
        banks={bankAccounts(books).map((id) => ({ id, label: accountLabeller(books.accounts, '')(id) }))}
        action={updateStatementAction}
        cancelHref={back}
      />
      <HistoryList history={found.history} timeZone={tz} />
    </div>
  );
}
