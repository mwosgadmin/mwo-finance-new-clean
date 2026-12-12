import Link from 'next/link';
import { getCurrencyLabel } from '@/lib/dal/post';
import { getBankAccounts } from '@/lib/dal/settings';
import { AccountRow, AddAccountForm } from '../forms';

export default async function AccountsSettingsPage() {
  const [accounts, currency] = await Promise.all([getBankAccounts(), getCurrencyLabel()]);
  const banks = accounts.filter((a) => a.kind !== 'CASH');
  const cash = accounts.filter((a) => a.kind === 'CASH');
  const table = (rows: typeof accounts, caption: string) => (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface">
      <table className="w-full text-sm">
        <caption className="border-b border-line px-3 py-2 text-left text-xs font-medium text-ink-2">{caption}</caption>
        <thead className="bg-sunken text-[11px] tracking-wide text-ink-2 uppercase">
          <tr className="border-b border-line text-left">
            <th className="w-36 px-3 py-2 font-medium">Code</th>
            <th className="px-3 py-2 font-medium">Name · account no. · what it is for</th>
            <th className="w-24 px-3 py-2" />
          </tr>
        </thead>
        <tbody>{rows.map((a) => <AccountRow key={a.id} account={a} currency={currency} />)}</tbody>
      </table>
    </div>
  );
  return (
    <div className="max-w-5xl space-y-5">
      <header>
        <Link href="/settings" className="text-xs text-ink-2 hover:underline">← Settings</Link>
        <h1 className="mt-1 text-xl font-semibold">Accounts &amp; fund sources</h1>
        <p className="mt-1 text-sm text-ink-2">
          The post&rsquo;s bank accounts, and the cash on hand every entry moves money between. Each bank account is either a{' '}
          <strong className="font-medium">Regular Fund</strong> account (ADAs are remitted into it) or a{' '}
          <strong className="font-medium">VF Collection Fund</strong> account (collections land in it, ADLs are drawn on it).
          A bank account can be deleted only while nothing uses it.
        </p>
      </header>
      <AddAccountForm />
      {banks.length ? table(banks, 'Bank accounts') : (
        <p className="rounded-lg border border-warn/40 bg-warn-soft/60 px-4 py-3 text-sm">
          There is no bank account yet. Add the post&rsquo;s Regular Fund and VF Collection Fund accounts above.
        </p>
      )}
      {table(cash, `Cash on hand — in ${currency} and in USD; part of every post’s books, so they cannot be deleted`)}
    </div>
  );
}
