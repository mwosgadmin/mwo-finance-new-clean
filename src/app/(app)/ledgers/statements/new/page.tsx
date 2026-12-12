import { accountLabeller } from '@/components/ledger';
import { bankAccounts } from '@/lib/engine';
import Link from 'next/link';
import { LedgerTabs } from '@/components/ledger';
import { getBooks } from '@/lib/dal/books';
import { requireEditor } from '@/lib/dal/session';
import { createStatementAction } from '../../actions';
import { StatementForm } from '../../statement-form';

export default async function NewStatementLinePage() {
  await requireEditor();
  const books = await getBooks();
  return (
    <div className="max-w-4xl space-y-5">
      <header className="space-y-3">
        <LedgerTabs active="statements" />
        <div>
          <Link href="/ledgers/statements" className="text-xs text-ink-2 hover:underline">← Bank statements</Link>
          <h1 className="mt-1 text-xl font-semibold">Add a statement line</h1>
          <p className="text-sm text-muted">Type one line from the bank statement. Then post it to the Ledger with “Post it”.</p>
        </div>
      </header>
      <StatementForm
        mode="new"
        initial={{}}
        funds={books.funds.map((f) => ({ id: f.id, name: f.name })).sort((a, b) => a.name.localeCompare(b.name))}
        banks={bankAccounts(books).map((id) => ({ id, label: accountLabeller(books.accounts, '')(id) }))}
        action={createStatementAction}
        cancelHref="/ledgers/statements"
      />
    </div>
  );
}
