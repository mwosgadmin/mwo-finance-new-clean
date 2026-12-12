import { BarChart } from '@/components/charts/BarChart';
import { CardGrid, CashHolders, ChecksPanel, HiddenCards, StatTile } from '@/components/overview';
import Link from 'next/link';
import { getBooks, getOverview } from '@/lib/dal/books';
import type { CheckResult } from '@/lib/engine';
import { cardKey, getHiddenCardKeys } from '@/lib/dal/cards';
import { getPostSettings } from '@/lib/dal/post';
import { requireUser } from '@/lib/dal/session';
import { missingPostSettings } from '@/lib/post';
import type { OverviewCard } from '@/lib/engine';
import { monthLong, usd } from '@/lib/format';

export default async function OverviewPage() {
  const [o, hiddenKeys, books, user, post] = await Promise.all([getOverview(), getHiddenCardKeys(), getBooks(), requireUser(), getPostSettings()]);
  // the post's bank accounts of a kind, by account number where one is set (Settings → Accounts)
  const bankHint = (kind: 'REGULAR' | 'VF') => books.accounts.filter((a) => a.kind === kind).map((a) => a.accountNo || a.name).join(' · ') || 'No account yet';
  const setupMissing = user.role === 'ADMIN' ? missingPostSettings(post) : [];
  const isHidden = (c: OverviewCard) => hiddenKeys.has(cardKey(c.fund, c.source));
  const hiddenCards = o.groups.flatMap((g) => g.cards).filter(isHidden);
  const lastMonth = o.trends.months.at(-1);
  const groups = o.groups.map((g) => ({ ...g, cards: g.cards.filter((c) => !isHidden(c)) }));
  const mooe = groups.find((g) => g.key === 'MOOE');
  const others = groups.filter((g) => g.key !== 'MOOE');
  const drafts = books.entries.filter((e) => e.status === 'DRAFT').length;
  const failing = o.checks.filter((c) => c.status === 'FAIL');
  const overdrawn = o.groups.flatMap((g) => g.cards).filter((c) => c.overdrawn > 0);

  return (
    <div className="max-w-7xl space-y-8">
      <header>
        <h1 className="text-xl font-semibold">Overview</h1>
        <p className="text-sm text-muted">
          Statements to {lastMonth ? monthLong(lastMonth) : '—'} · amounts in USD unless marked {o.currency}
        </p>
      </header>

      {setupMissing.length > 0 && (
        <p className="rounded-lg border border-warn/40 bg-warn-soft/60 px-4 py-3 text-sm">
          <b className="font-semibold">Finish setting up the post:</b> {setupMissing.join(', ')} still to be set in{' '}
          <Link href="/settings/post" className="underline">Settings → Post &amp; currency</Link>. Then check the bank accounts and
          sub-accounts, add the users, and enter the ADAs / ADLs and opening balances.
        </p>
      )}

      <Attention drafts={drafts} failing={failing} overdrawn={overdrawn} />

      <section aria-label="Balances" className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Regular Fund" hint={bankHint('REGULAR')} value={o.accounts.regularFund} source="REGULAR" />
        <StatTile label="VF Collection Fund" hint={bankHint('VF')} value={o.accounts.vfCollectionFund} source="VF" />
        <StatTile
          label="Cash on hand (USD equivalent)"
          hint={`USD ${usd(o.accounts.cashUsd)} + ${o.currency} ${usd(o.accounts.cashLocal)} (≈ USD ${usd(o.accounts.cashLocalUsd)})`}
          value={o.accounts.cashOnHand}
        >
          <CashHolders holders={o.accounts.cashBySubAccount} currency={o.currency} />
        </StatTile>
        <StatTile label="VF free to commit" hint={`after ${usd(o.freeToCommit.undrawn)} undrawn ADL`} value={o.freeToCommit.free} />
      </section>

      {/* spending of the MOOE and AKSYON Fund sub-accounts month to month, each on its own chart; bank balances are on the tiles above */}
      <section aria-label="Spending" className="grid gap-3 lg:grid-cols-2">
        {o.trends.spending.funds.map((f, i) => (
          <BarChart
            key={f.fund}
            title={`${f.name} — spending`}
            subtitle="Payments by liquidation month, USD value"
            months={o.trends.spending.months}
            values={f.values}
            series={i === 0 ? 'series-2' : 'series-1'}
          />
        ))}
      </section>

      {mooe && mooe.cards.length > 0 && (
        <section aria-labelledby="mooe" className="space-y-3">
          <h2 id="mooe" className="text-base font-semibold">MOOE</h2>
          {(['VF', 'REGULAR'] as const).map((source) => {
            const cards = mooe.cards.filter((c) => c.source === source);
            if (!cards.length) return null;
            return (
              <div key={source} className="space-y-2">
                <h3 className="text-xs font-medium uppercase tracking-wide text-muted">
                  {source === 'VF' ? 'Through ADL — VF Collection Fund' : 'Through ADA — Regular Fund'}
                </h3>
                <CardGrid cards={cards} hideable />
              </div>
            );
          })}
        </section>
      )}

      {others.map((g) => g.cards.length > 0 && (
        <section key={g.key} aria-labelledby={g.key} className="space-y-3">
          <h2 id={g.key} className="text-base font-semibold">{g.title}</h2>
          <CardGrid cards={g.cards} hideable />
        </section>
      ))}

      <HiddenCards cards={hiddenCards} />

      <section aria-labelledby="checks" className="space-y-3">
        <h2 id="checks" className="text-base font-semibold">Checks</h2>
        <ChecksPanel checks={o.checks} />
      </section>
    </div>
  );
}

/** What someone must act on comes first (interface reference: attention, then balances, then fund cards). */
function Attention({ drafts, failing, overdrawn }: { drafts: number; failing: CheckResult[]; overdrawn: OverviewCard[] }) {
  const chip = 'flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm hover:border-axis';
  const sev = (tone: 'warn' | 'critical') => <span aria-hidden className={`h-2 w-2 shrink-0 rounded-sm ${tone === 'warn' ? 'bg-warn' : 'bg-critical'}`} />;
  const items: React.ReactNode[] = [];
  if (drafts) {
    items.push(<Link key="drafts" href="/ledgers?status=DRAFT" className={chip}>{sev('warn')}<b className="font-semibold">{drafts} {drafts === 1 ? 'draft' : 'drafts'}</b> waiting for approval</Link>);
  }
  for (const c of overdrawn) {
    items.push(
      <Link key={`${c.fund}-${c.source}`} href={`/accounts/${encodeURIComponent(c.fund)}?source=${c.source}`} className={chip}>
        {sev('critical')}<b className="font-semibold">Overdrawn</b> {c.name} · USD {usd(c.overdrawn)}
      </Link>,
    );
  }
  if (failing.length) {
    items.push(
      <a key="checks" href="#checks" className={chip}>
        {sev('critical')}<b className="font-semibold">{failing.length} {failing.length === 1 ? 'check needs' : 'checks need'} attention</b> · {failing.map((c) => c.id).join(', ')}
      </a>,
    );
  }
  if (!items.length) {
    return <p className="flex items-center gap-2 text-sm text-ink-2"><span aria-hidden className="text-good">✓</span>Nothing waiting: no drafts, nothing overdrawn, every check passes.</p>;
  }
  return <nav aria-label="Needs attention" className="flex flex-wrap gap-2">{items}</nav>;
}
