import Link from 'next/link';
import { getBankAccounts, getFunds } from '@/lib/dal/settings';
import { AddFundForm, FundRowForm } from '../forms';

export default async function SubAccountsSettingsPage() {
  const [funds, accounts] = await Promise.all([getFunds(), getBankAccounts()]);
  const active = funds.filter((f) => f.active);
  const retired = funds.filter((f) => !f.active);
  return (
    <div className="max-w-7xl space-y-5">
      <header>
        <Link href="/settings" className="text-xs text-ink-2 hover:underline">← Settings</Link>
        <h1 className="mt-1 text-xl font-semibold">Sub-accounts</h1>
        <p className="mt-1 text-sm text-ink-2">
          Each sub-account holds its own money, has its own page under Sub-accounts in the menu, and is reported on its own.
          Columns: name, category, station, the usual authority (ADA or ADL — a withdrawal on its page draws under that kind)
          and the home account. A sub-account can be deleted only while nothing uses it; one with entries is retired by
          unticking “Active”. The built-in ones (VF-POOL, MAINT, INT-ADJ) are part of every post&rsquo;s books.
        </p>
      </header>
      <AddFundForm accounts={accounts} />
      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full text-sm">
          <thead className="bg-sunken text-[11px] tracking-wide text-ink-2 uppercase">
            <tr className="border-b border-line text-left">
              <th className="w-32 px-3 py-2 font-medium">Code</th>
              <th className="px-3 py-2 font-medium">Name · category · station · authority · home account</th>
              <th className="w-24 px-3 py-2" />
            </tr>
          </thead>
          <tbody>{[...active, ...retired].map((f) => <FundRowForm key={f.id} fund={f} accounts={accounts} />)}</tbody>
        </table>
      </div>
      {retired.length > 0 && <p className="text-xs text-muted">{retired.length} retired sub-account{retired.length === 1 ? '' : 's'} listed last.</p>}
    </div>
  );
}
