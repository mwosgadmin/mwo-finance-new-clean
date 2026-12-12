import { getCurrencyLabel } from '@/lib/dal/post';
import Link from 'next/link';
import {
  accountLabeller, EntryStatusTag, FIELD, FilterSelect, firstParam, isProvisional, isUnassigned, LedgerTabs, Money, Pager, ResetLink, sideLabel, SortLink, typeLabel,
  WITHDRAWAL_ROW, WITHDRAWAL_TAG, type SearchParams,
} from '@/components/ledger';
import { getBooks } from '@/lib/dal/books';
import { requireUser } from '@/lib/dal/session';
import { FilterForm } from '@/components/filter-form';
import { BulkApproveBar, SelectAllBox } from './bulk-approve';
import {
  dvFor, entriesMovement, filterEntries, isLedgerSort, LEDGER_FILTER_KEYS, LEDGER_SORT_DESC, ledgerFilterOptions, sortEntries,
  type LedgerFilter, type LedgerSort,
} from '@/lib/engine';
import { monthLong, usd } from '@/lib/format';

const PAGE_SIZE = 100;

export default async function LedgersPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const filter: LedgerFilter = Object.fromEntries(LEDGER_FILTER_KEYS.map((k) => [k, firstParam(sp[k])]).filter(([, v]) => v));
  const [books, user, cur] = await Promise.all([getBooks(), requireUser(), getCurrencyLabel()]);
  const accountLabel = accountLabeller(books.accounts, cur);
  const options = ledgerFilterOptions(books);
  // the column the entries are ordered by, and which way; both ride in the URL beside the filters
  const sortParam = firstParam(sp.sort);
  const sort: LedgerSort = isLedgerSort(sortParam) ? sortParam : 'date';
  const desc = firstParam(sp.dir) ? firstParam(sp.dir) === 'desc' : LEDGER_SORT_DESC[sort];
  const sorted = !(sort === 'date' && desc === LEDGER_SORT_DESC.date);
  const order: Record<string, string> = sorted ? { sort, dir: desc ? 'desc' : 'asc' } : {};
  const rows = sortEntries(filterEntries(books.entries, filter), sort, desc);
  const movement = entriesMovement(rows, filter);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number(firstParam(sp.page)) || 1));
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pageHref = (p: number) => {
    const q = new URLSearchParams({ ...(filter as Record<string, string>), ...order });
    if (p > 1) q.set('page', String(p));
    return q.size ? `/ledgers?${q}` : '/ledgers';
  };
  // clicking the column you are already on turns it around; a new column starts the way it reads best
  const sortHref = (col: LedgerSort) => {
    const d = col === sort ? !desc : LEDGER_SORT_DESC[col];
    const q = new URLSearchParams({ ...(filter as Record<string, string>), ...(col === 'date' && d === LEDGER_SORT_DESC.date ? {} : { sort: col, dir: d ? 'desc' : 'asc' }) });
    return q.size ? `/ledgers?${q}` : '/ledgers';
  };
  const ariaSort = (col: LedgerSort) => (col === sort ? (desc ? 'descending' : 'ascending') : undefined) as React.AriaAttributes['aria-sort'];
  const filtered = Object.keys(filter).length > 0;
  const drafts = books.entries.filter((e) => e.status === 'DRAFT').length;
  const unassigned = books.entries.filter((e) => e.status !== 'VOID' && isUnassigned(e)).length;
  // Admins reviewing drafts get checkboxes and the bulk approve bar
  const bulk = user.role === 'ADMIN' && filter.status === 'DRAFT';

  return (
    <div className="max-w-7xl space-y-5">
      <header className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">Ledgers</h1>
            <p className="text-sm text-muted">Every movement of money, {sorted ? 'sorted by the column marked with an arrow' : 'newest first'} · liquidation month shown under the date</p>
          </div>
          {user.role !== 'VIEWER' && <Link href="/ledgers/new" className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-on-brand shadow-sm hover:opacity-90">New entry</Link>}
        </div>
        <LedgerTabs active="transactions" />
      </header>

      {drafts > 0 && filter.status !== 'DRAFT' && (
        <Link href="/ledgers?status=DRAFT" className="block rounded-lg border border-line bg-surface px-4 py-2.5 text-sm hover:border-axis">
          <span aria-hidden className="mr-1.5 text-muted">●</span>
          {drafts} {drafts === 1 ? 'draft is' : 'drafts are'} waiting for an Admin to approve — <span className="underline">review</span>
        </Link>
      )}

      {/* recorded before the cash that funds them: they need an ADA / ADL putting on them (12 Nov 2026) */}
      {unassigned > 0 && filter.unassigned !== '1' && (
        <Link href="/ledgers?unassigned=1" className="block rounded-lg border border-warn/40 bg-warn-soft/60 px-4 py-2.5 text-sm hover:border-warn">
          <span aria-hidden className="mr-1.5 text-warn">!</span>
          {unassigned} {unassigned === 1 ? 'payment has' : 'payments have'} no authority yet — entered before the cash that funds them.{' '}
          <span className="underline">See them</span>
        </Link>
      )}

      <FilterForm action="/ledgers" className="grid gap-3 rounded-lg border border-line bg-surface p-3 sm:grid-cols-2 lg:grid-cols-4">
        {sorted && <><input type="hidden" name="sort" value={sort} /><input type="hidden" name="dir" value={desc ? 'desc' : 'asc'} /></>}
        <label className="block text-xs text-ink-2 sm:col-span-2">
          Search
          <input name="q" type="search" defaultValue={filter.q} placeholder="Particulars, payee, OR no., amount, entry id…" className={FIELD} />
        </label>
        <FilterSelect name="account" label="Account" value={filter.account} options={options.accounts.map((a) => [a, accountLabel(a)])} />
        <FilterSelect name="fund" label="Sub-account" value={filter.fund} options={options.funds.map((f) => [f.id, f.name])} />
        <FilterSelect name="authority" label="ADA / ADL" value={filter.authority} options={options.authorities.map((a) => [a, a])} />
        <FilterSelect name="month" label="Liquidation month" value={filter.month} options={options.months.map((m) => [m, monthLong(m)])} />
        <FilterSelect name="type" label="Type" value={filter.type} options={options.types.map((t) => [t, typeLabel(t)])} />
        <div className="grid grid-cols-[1fr_auto] items-end gap-2">
          <FilterSelect name="status" label="Status" value={filter.status} options={options.statuses.map((s) => [s, s.charAt(0) + s.slice(1).toLowerCase()])} />
          <div className="flex items-center gap-2 pb-0.5">
            <button type="submit" className="rounded-md bg-brand px-3 py-1.5 text-sm font-semibold text-on-brand shadow-sm hover:opacity-90">Apply</button>
            <ResetLink href="/ledgers" active={filtered || sorted} />
          </div>
        </div>
      </FilterForm>

      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 text-sm">
        <p className="text-ink-2">
          {rows.length.toLocaleString('en-US')} {rows.length === 1 ? 'entry' : 'entries'}
          {movement && (
            <span className="ml-3">
              · in <Money cents={movement.in} /> · out <Money cents={movement.out} /> · net{' '}
              <span className="font-medium text-ink"><Money cents={movement.in - movement.out} /></span>
              <span className="ml-1 text-xs text-muted">(posted entries)</span>
            </span>
          )}
        </p>
        <Pager page={page} pages={pages} href={pageHref} />
      </div>

      {/* stays after the last draft is approved, so its confirmation is still shown */}
      {bulk && <BulkApproveBar filter={filter as Record<string, string>} drafts={rows.length} />}

      <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-sm">
        {/* fixed column widths so the table fits the page; particulars take what is left */}
        <table className="w-full table-fixed text-xs xl:text-sm">
          <thead className="bg-sunken text-[11px] tracking-wide text-ink-2 uppercase">
            <tr className="border-b border-line">
              {bulk && <th className="w-10 px-3 py-2"><SelectAllBox /></th>}
              <th className="w-24 px-3 py-2 text-left font-medium xl:w-28" aria-sort={ariaSort('date')}><SortLink label="Date" href={sortHref('date')} on={sort === 'date'} desc={desc} /></th>
              <th className="w-28 px-3 py-2 text-left font-medium xl:w-32">Type</th>
              <th className="w-32 px-3 py-2 text-left font-medium xl:w-40">From → to</th>
              <th className="hidden w-32 px-3 py-2 text-left font-medium xl:table-cell" aria-sort={ariaSort('authority')}><SortLink label="ADA / ADL" href={sortHref('authority')} on={sort === 'authority'} desc={desc} /></th>
              <th className="px-3 py-2 text-left font-medium" aria-sort={ariaSort('payee')}><SortLink label="Payee" href={sortHref('payee')} on={sort === 'payee'} desc={desc} /> · particulars</th>
              <th className="w-28 px-3 py-2 text-right font-medium xl:w-[7.5rem]" aria-sort={ariaSort('amount')}><SortLink label="Amount" href={sortHref('amount')} on={sort === 'amount'} desc={desc} /></th>
              <th className="w-24 px-3 py-2 text-right font-medium xl:w-28">USD</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((e) => {
              const dv = dvFor(e);
              return (
              <tr
                key={e.id}
                // alternate soft bands, a purple wash on hover, and an amber (draft) or grey (void) edge on the left;
                // withdrawals (cash drawn from a bank) carry a blue band so they stand out from payments
                className={`border-b border-line/70 align-top transition-colors last:border-0 hover:bg-brand-soft/70 ${
                  e.type === 'WITHDRAWAL' ? WITHDRAWAL_ROW : 'even:bg-sunken/60'
                } ${e.status === 'VOID' ? 'text-muted line-through' : ''}`}
                style={e.status === 'POSTED' ? undefined : { boxShadow: `inset 3px 0 0 var(--${e.status === 'DRAFT' ? 'warn' : 'axis'})` }}
              >
                {bulk && (
                  <td className="px-3 py-2">
                    <input type="checkbox" name="ids" value={e.id} form="bulk-approve" data-usd={e.usd} aria-label={`Select ${e.id}`} className="h-4 w-4" />
                  </td>
                )}
                <td className="px-3 py-2 whitespace-nowrap">
                  <Link href={`/ledgers/${encodeURIComponent(e.id)}`} className="hover:underline">{e.date}</Link>
                  <div className="text-xs text-muted">{e.month}</div>
                </td>
                <td className="px-3 py-2">
                  <span className={e.type === 'WITHDRAWAL' ? WITHDRAWAL_TAG : 'inline-block rounded-full bg-sunken px-2 py-0.5 text-xs font-medium whitespace-nowrap text-ink-2'}>{typeLabel(e.type)}</span>
                  <div className="-ml-1.5 mt-1"><EntryStatusTag status={e.status} provisional={isProvisional(e)} unassigned={isUnassigned(e)} /></div>
                </td>
                <td className="px-3 py-2 text-xs break-words text-ink-2">
                  <div>{sideLabel(e.fromFund, e.fromAccount)}</div>
                  <div>→ {sideLabel(e.toFund, e.toAccount)}</div>
                  {e.chargeFund && e.chargeFund !== e.fromFund && e.chargeFund !== e.toFund && <div className="text-muted">charged to {e.chargeFund}</div>}
                </td>
                <td className="hidden px-3 py-2 text-xs break-words xl:table-cell">{e.authorityRef || <span className="text-muted">—</span>}</td>
                <td className="px-3 py-2">
                  {e.payee && e.particulars && <div className="truncate font-medium" title={e.payee}>{e.payee}</div>}
                  <Link href={`/ledgers/${encodeURIComponent(e.id)}`} className="line-clamp-2 hover:underline" title={e.particulars}>
                    {e.particulars || e.payee || <span className="text-muted">{e.id}</span>}
                  </Link>
                  {(e.orNo || dv) && (
                    <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted">
                      {e.orNo && <span>OR {e.orNo}</span>}
                      {/* only a disbursement on a tracker sub-account has a voucher to issue */}
                      {dv && <Link href={dv.path} className="underline hover:text-ink">DV</Link>}
                    </div>
                  )}
                </td>
                <td className="px-3 py-2 text-right"><Money cents={e.amount} currency={e.currency === 'LOCAL' ? cur : e.currency} /></td>
                <td className="px-3 py-2 text-right font-medium tabular whitespace-nowrap">{usd(e.usd)}</td>
              </tr>
              );
            })}
            {!shown.length && (
              <tr><td colSpan={bulk ? 8 : 7} className="px-3 py-8 text-center text-ink-2">No entries match these filters.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Pager page={page} pages={pages} href={pageHref} />
    </div>
  );
}
