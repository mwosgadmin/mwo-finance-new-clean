import Link from 'next/link';
import { firstParam, LedgerTabs, type SearchParams } from '@/components/ledger';
import { getBooks } from '@/lib/dal/books';
import { postToday } from '@/lib/dal/post';
import { requireEditor } from '@/lib/dal/session';
import { getPayors } from '@/lib/dal/tracker';
import { TXN_TYPES, type LedgerEntry, type TxnType } from '@/lib/engine';
import { createEntryAction } from '../actions';
import { EntryForm } from '../entry-form';
import { entryFormOptions } from '../form-options';

export default async function NewEntryPage({ searchParams }: { searchParams: SearchParams }) {
  const [sp, user, books, payors, today] = await Promise.all([searchParams, requireEditor(), getBooks(), getPayors(), postToday()]);
  const line = books.statements.find((s) => s.id === firstParam(sp.stmt));

  // "Post it" from the bank statements page starts from that line
  let initial: Partial<LedgerEntry> = { date: today };
  if (line) {
    const type = (TXN_TYPES as readonly string[]).includes(line.type) ? (line.type as TxnType) : undefined;
    const bankSide = { fund: line.fund, account: line.account };
    initial = {
      date: line.date, currency: 'USD', amount: Math.abs(line.credit - line.debit), stmtLineId: line.id, authorityRef: line.authorityRef, type,
      ...(line.debit
        ? { fromAccount: bankSide.account, fromFund: bankSide.fund, toAccount: 'EXTERNAL' }
        : { fromAccount: 'EXTERNAL', toAccount: bankSide.account, toFund: bankSide.fund }),
    };
  }

  return (
    <div className="max-w-4xl space-y-5">
      <header className="space-y-3">
        <LedgerTabs active="transactions" />
        <div>
          <Link href="/ledgers" className="text-xs text-ink-2 hover:underline">← Transactions</Link>
          <h1 className="mt-1 text-xl font-semibold">New entry</h1>
          {line && <p className="text-sm text-muted">From statement line {line.id}: {line.description}</p>}
        </div>
      </header>
      <EntryForm mode="new" isAdmin={user.role === 'ADMIN'} initial={initial} options={entryFormOptions(books, '', payors)} action={createEntryAction} cancelHref={line ? '/ledgers/statements' : '/ledgers'} />
    </div>
  );
}
