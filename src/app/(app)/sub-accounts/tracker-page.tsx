import Link from 'next/link';
import {
  EntryStatusTag, FIELD, FilterSelect, firstParam, isProvisional, isUnassigned, Money, Pager, ResetLink, SortLink, WITHDRAWAL_AMOUNT, WITHDRAWAL_ROW, WITHDRAWAL_TAG,
  type SearchParams,
} from '@/components/ledger';
import { notFound } from 'next/navigation';
import { getBooks } from '@/lib/dal/books';
import { getCurrencyLabel, postToday } from '@/lib/dal/post';
import { requireUser } from '@/lib/dal/session';
import { getLocalHires, getPayors, getRestampPlan, getTracker } from '@/lib/dal/tracker';
import {
  authorityStatus, BANK_KIND_LABEL, dvFor, entryAfClassification, filterTrackerRows, fundCategory, isPayment, isTrackerSort, lastDayOf, localHireSummary, sortTrackerRows,
  TRACKER_FILTER_KEYS, TRACKER_SORT_DESC, trackerFilterOptions,
  type LocalHireSummary, type RestampChange, type Slice, type SpendBreakdown, type Tracker, type TrackerFilter, type TrackerSort,
} from '@/lib/engine';
import { formatCents } from '@/lib/engine/money';
import { monthLong, rate as formatRate } from '@/lib/format';
import { FilterForm } from '@/components/filter-form';
import { PaidToggle } from './paid-toggle';
import { RestampPanel, type RestampRow } from './restamp';
import { TrackerForm, type PayeeDefaults } from './tracker-form';

const PAGE_SIZE = 50;

/** A sub-account tracker page: MOOE and the CDRec-only sub-accounts by WFP program, AKSYON Fund by classification. */
export async function TrackerPage({ fund, searchParams }: { fund: string; searchParams: SearchParams }) {
  const sp = await searchParams;
  const month = firstParam(sp.month);
  const [user, tracker, books, payors, cur, today] = await Promise.all([
    requireUser(), getTracker(fund, month || undefined), getBooks(), getPayors(), getCurrencyLabel(), postToday(),
  ]);
  if (!tracker) notFound();
  const t = tracker;
  const config = t;
  // amounts carry LOCAL or USD; LOCAL prints as the post's currency
  const ccy = (c: string) => (c === 'LOCAL' ? cur : c);
  // The plan replays every entry of the sub-account, so it is worked out only when an Admin asks for it
  // (?restamp=1), not on every visit to the page (3 Dec 2026).
  const restampAsked = firstParam(sp.restamp) === '1';
  const restamp = user.role === 'ADMIN' && restampAsked ? await getRestampPlan(fund, t.month) : null;
  const isAdmin = user.role === 'ADMIN';
  // the Local Hire pages show the staff and what the year should have cost, in place of the spending overview
  // what was disbursed in the period: this sub-account's posted payments from January to the month chosen, less refunds
  const paidInPeriod = () => t.rows
    .filter(({ entry: e, credit, debit }) => e.status === 'POSTED' && e.date >= `${t.month.slice(0, 4)}-01-01` && e.date <= lastDayOf(t.month)
      && (credit ? isPayment(e.type) : e.type === 'REFUND' && !!debit))
    .map(({ entry: e, credit, debit }) => {
      const a = credit ?? debit!;
      const sign = credit ? 1 : -1;
      return { payee: e.payee, local: a.currency === 'LOCAL' ? sign * a.amount : 0, usd: a.currency === 'USD' ? sign * a.amount : 0 };
    });
  const staff = fundCategory(books.funds.find((f) => f.id === fund)) === 'LOCAL_HIRE' ? localHireSummary(await getLocalHires(), fund, t.month, paidInPeriod()) : null;
  const af = t.kind === 'AF';
  // an ADA's money waits in the Regular Fund; an ADL's in the VF Collection Fund
  const ada = t.authorityType === 'ADA';
  const withdrawFrom = books.accounts.find((a) => a.id === t.withdrawFrom.account);

  // month also picks the month of the spending overview, so there is one month control on the page
  const filter: TrackerFilter = Object.fromEntries(TRACKER_FILTER_KEYS.map((k) => [k, firstParam(sp[k])]).filter(([, v]) => v));
  const filtered = Object.keys(filter).length > 0;
  const options = trackerFilterOptions(t.rows);

  // the column the entries are ordered by, and which way; both ride in the URL so the filters survive a re-sort
  const sortParam = firstParam(sp.sort);
  const sort: TrackerSort = isTrackerSort(sortParam) ? sortParam : 'date';
  const desc = firstParam(sp.dir) ? firstParam(sp.dir) === 'desc' : TRACKER_SORT_DESC[sort];
  const rows = sortTrackerRows(filterTrackerRows(t.rows, filter), sort, desc);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number(firstParam(sp.page)) || 1));
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const sorted = !(sort === 'date' && desc === TRACKER_SORT_DESC.date);
  const order = sorted ? { sort, dir: desc ? 'desc' : 'asc' } : {};
  const href = (params: Record<string, string>) => {
    const q = new URLSearchParams({ ...filter, ...order, ...(restampAsked ? { restamp: '1' } : {}), ...params } as Record<string, string>);
    for (const [k, v] of [...q]) if (!v) q.delete(k);
    return q.size ? `${config.path}?${q}` : config.path;
  };
  const ariaSort = (col: TrackerSort) => (col === sort ? (desc ? "descending" : "ascending") : undefined) as React.AriaAttributes["aria-sort"];
  const pageHref = (p: number) => href(p > 1 ? { page: String(p) } : {});
  // clicking the column you are already on turns it around; a new column starts the way it reads best
  const sortHref = (col: TrackerSort) =>
    href({ page: '', sort: col, dir: (col === sort ? !desc : TRACKER_SORT_DESC[col]) ? 'desc' : 'asc' });

  // the latest payment to each payee fills in its grouping and payor when that payee is picked again
  const payeeDefaults: PayeeDefaults = {};
  for (const r of t.rows) {
    const p = r.entry.payee;
    if (!p || !r.credit || payeeDefaults[p]) continue;
    const c = entryAfClassification(r.entry);
    payeeDefaults[p] = {
      uacsId: r.entry.uacsId, programId: r.entry.programId, classification: c.classification, subclassification: c.subclassification,
      payor: r.entry.payor && payors.includes(r.entry.payor) ? r.entry.payor : '',
    };
  }
  const payees = Object.keys(payeeDefaults).sort((a, b) => a.localeCompare(b));
  const uacs = books.uacs.filter((u) => u.active && !/^AF-\d\d$/.test(u.id)).map((u) => ({ id: u.id, code: u.code, name: u.name })).sort((a, b) => a.name.localeCompare(b.name));
  const received = new Map(books.authorities.map((a) => [a.ref, a.dateReceived || a.dateIssued]));
  const authorities = authorityStatus(books).filter((a) => a.type === t.authorityType && a.fund === t.fund && a.status !== 'SUPERSEDED')
    .map((a) => ({ ref: a.ref, open: a.status === 'OPEN', undrawn: a.unwithdrawn }))
    // oldest received first: that is the one a withdrawal draws on (FIFO, rulebook §6). Newest-first would put the
    // latest authority at the top of the list, and draws would be charged to it while older ones still held money.
    .sort((a, b) => Number(b.open) - Number(a.open) || (received.get(a.ref) || '9999').localeCompare(received.get(b.ref) || '9999') || a.ref.localeCompare(b.ref));

  return (
    <div className="max-w-7xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{t.title}</h1>
          <p className="text-sm text-muted">Tracker · {sorted ? 'sorted by the column marked with an arrow' : 'newest entries first'} · amounts marked {cur} or USD</p>
        </div>
        {isAdmin && <Link href="/settings/payors" className="text-sm text-ink-2 underline hover:text-ink">Edit payor list</Link>}
      </header>

      <section aria-label="Balances" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card label="Cash on hand" tone={ada ? 'regular' : 'vf'}>
          <Big><Money cents={t.cash.local} currency={cur} /></Big>
          {/* USD cash is cash too: when there is any it reads at the same size, not as a footnote (2 Dec 2026) */}
          {t.cash.usd !== 0 && <Big><Money cents={t.cash.usd} /></Big>}
          <LocalByRate lots={t.cashByLot} cur={cur} />
          {t.cash.usd === 0 && <Line>USD cash <Money cents={t.cash.usd} /></Line>}
          <Line muted>All cash ≈ <Money cents={t.cash.usdEquivalent} /></Line>
        </Card>
        <Card label="Bank / not yet withdrawn" tone="regular">
          <Big><Money cents={t.notWithdrawn} /></Big>
          <Line muted>{ada ? `Not yet withdrawn from the ADAs (${BANK_KIND_LABEL.REGULAR})` : `Not yet withdrawn from the ADLs (${BANK_KIND_LABEL.VF})`}</Line>
          <Line>{BANK_KIND_LABEL.REGULAR} <Money cents={t.bankRegular} /></Line>
          {!withdrawFrom && (
            <Line muted>No {ada ? BANK_KIND_LABEL.REGULAR : BANK_KIND_LABEL.VF} account to withdraw from — {isAdmin ? <Link href="/settings/accounts" className="underline">add one</Link> : 'ask an Admin to add one'}.</Line>
          )}
          <Line>Available for utilization <Money cents={t.availableForUtilization} /></Line>
        </Card>
        <Card label={`Expenses this month · ${monthLong(t.thisMonth.month)}`}>
          <Big><Money cents={t.thisMonth.local} currency={cur} /></Big>
          <Line>Paid in USD value <Money cents={t.thisMonth.usd} /></Line>
          <Line muted>{t.thisMonth.count} {t.thisMonth.count === 1 ? 'payment' : 'payments'} so far (posted)</Line>
        </Card>
        <Card
          label="Payables — owed to payors"
          tone={t.payables.length ? 'owed' : 'plain'}
          action={<Link href="/payables" className="text-xs text-ink-2 underline hover:text-ink">All payables</Link>}
        >
          {t.payables.length ? (
            <>
              <Big><Money cents={t.payablesTotal.local} currency={cur} /></Big>
              {t.payablesTotal.usd !== 0 && <Line>and <Money cents={t.payablesTotal.usd} /></Line>}
              <ul className="mt-2 space-y-0.5 border-t border-line pt-2">
                {t.payables.map((p) => (
                  <li key={p.payor} className="flex justify-between gap-2 text-xs">
                    <span>{p.payor} <span className="text-muted">· {p.count}</span></span>
                    <span className="text-right">
                      {p.local !== 0 && <Money cents={p.local} currency={cur} />}
                      {p.usd !== 0 && <> <Money cents={p.usd} /></>}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <Big><Money cents={0} currency={cur} /></Big>
              <Line muted>Nothing owed — every payor has been paid.</Line>
            </>
          )}
        </Card>
      </section>

      {staff ? (
        <LocalHires
          staff={staff}
          months={t.spendMonths}
          spent={t.breakdown.ytd}
          isAdmin={isAdmin}
          cur={cur}
          keep={{ ...(filter.payee ? { payee: filter.payee } : {}), ...(filter.q ? { q: filter.q } : {}), ...(order as Record<string, string>) }}
        />
      ) : (
      <details className="group rounded-lg border border-line bg-surface" open={!!month}>
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
          Spending overview — by {t.dimensions.first.toLowerCase()} and {t.dimensions.second.toLowerCase()}
        </summary>
        <div className="space-y-4 border-t border-line p-4">
          <form className="flex flex-wrap items-end gap-2">
            {/* keep the entry filters when the overview month changes */}
            {filter.payee && <input type="hidden" name="payee" value={filter.payee} />}
            {filter.q && <input type="hidden" name="q" value={filter.q} />}
            {sorted && <><input type="hidden" name="sort" value={sort} /><input type="hidden" name="dir" value={desc ? 'desc' : 'asc'} /></>}
            <label className="block text-xs text-ink-2">
              Month
              <select name="month" defaultValue={t.month} className={FIELD}>
                {t.spendMonths.map((m) => <option key={m} value={m}>{monthLong(m)}</option>)}
              </select>
            </label>
            <button type="submit" className="rounded-md border border-line px-3 py-1.5 text-sm hover:border-axis">Show</button>
          </form>
          <div className="grid gap-4 lg:grid-cols-2">
            <Breakdown title={monthLong(t.month)} b={t.breakdown.month} dimensions={t.dimensions} cur={cur} />
            <Breakdown title={`Year to date · January – ${monthLong(t.month)}`} b={t.breakdown.ytd} dimensions={t.dimensions} cur={cur} />
          </div>
          <p className="text-xs text-muted">Posted payments, by transaction date. Shares are of the USD value, so {cur} and USD payments count together.</p>
        </div>
      </details>
      )}

      {/* late entries can land on a lot the later withdrawals have already used up; an Admin puts the month right here */}
      {isAdmin && !restamp && (
        <p className="text-sm">
          <Link href={href({ restamp: '1' })} scroll={false} className="text-ink-2 underline hover:text-ink">
            Check whether any payment is charged to cash that was already spent (re-stamp)
          </Link>
        </p>
      )}
      {isAdmin && restamp && (
        <RestampPanel
          fund={fund}
          month={t.month}
          rows={restamp.changes.map(restampRow)}
          needSplit={restamp.needSplit.map(restampRow)}
          settled={restamp.settled}
        />
      )}

      {user.role !== 'VIEWER' && (
      /* closed until asked for, so the entries are on the first screen (3 Dec 2026). `open` is left to the browser:
         once opened it stays open through "Post & add another". */
      <details className="group/add rounded-lg border border-line bg-surface">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
          <span className="rounded-md bg-brand px-3 py-1.5 font-semibold text-on-brand shadow-sm group-open/add:hidden">+ Add new entry</span>
          <span className="hidden group-open/add:inline">Add new entry</span>
          <span className="ml-auto hidden text-xs font-normal text-ink-2 underline group-open/add:inline">Close</span>
        </summary>
        <div className="border-t border-line p-4">
          <TrackerForm
            fund={t.fund}
            kind={t.kind}
            authorityType={t.authorityType}
            today={today}
            currency={cur}
            isAdmin={isAdmin}
            uacs={uacs}
            programs={books.programs.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name }))}
            payors={payors}
            payees={payees}
            payeeDefaults={payeeDefaults}
            authorities={authorities}
            localLot={t.localLot}
          />
          {!payors.length && <p className="mt-2 text-xs text-muted">The payor list is empty.{isAdmin ? ' Add names with “Edit payor list”.' : ' Ask an Admin to add the names.'}</p>}
        </div>
      </details>
      )}

      <section aria-labelledby="entries" className="space-y-2">
        <h2 id="entries" className="text-base font-semibold">Entries</h2>

        <FilterForm action={config.path} className="grid gap-3 rounded-lg border border-line bg-surface p-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* applying a filter keeps the order the entries were put in */}
          {restampAsked && <input type="hidden" name="restamp" value="1" />}
          {sorted && <><input type="hidden" name="sort" value={sort} /><input type="hidden" name="dir" value={desc ? 'desc' : 'asc'} /></>}
          <label className="block text-xs text-ink-2 sm:col-span-2">
            Search
            <input
              id="tracker-q"
              name="q"
              type="search"
              defaultValue={filter.q}
              placeholder="Payee, particulars, OR no.…"
              className={FIELD}
            />
          </label>
          <FilterSelect name="month" label="Month" value={filter.month} options={options.months.map((m) => [m, monthLong(m)])} />
          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            <FilterSelect name="payee" label="Payee" value={filter.payee} options={options.payees.map((p) => [p, p])} />
            <div className="flex items-center gap-2 pb-0.5">
              <button type="submit" className="rounded-md bg-ink px-3 py-1.5 text-sm text-page hover:opacity-90">Apply</button>
              <ResetLink href={config.path} active={filtered || sorted} />
            </div>
          </div>
        </FilterForm>

        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm text-ink-2">
            {rows.length.toLocaleString('en-US')} {rows.length === 1 ? 'entry' : 'entries'}
            {filtered && <span className="text-muted"> of {t.rows.length.toLocaleString('en-US')}</span>}
            {filter.month && <span className="text-muted"> · {monthLong(filter.month)}</span>}
          </p>
          <Pager page={page} pages={pages} href={pageHref} />
        </div>
        <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-sm">
          {/* fixed column widths so the table fits the page; payee and particulars take what is left */}
          <table className="w-full table-fixed text-xs xl:text-sm">
            <thead className="bg-sunken text-[11px] tracking-wide text-ink-2 uppercase">
              <tr className="border-b border-line">
                <th className="w-24 px-3 py-2 text-left font-medium xl:w-28" aria-sort={ariaSort('date')}>
                  <SortLink label="Date" href={sortHref('date')} on={sort === 'date'} desc={desc} /> · OR
                </th>
                <th className="px-3 py-2 text-left font-medium" aria-sort={ariaSort('payee')}>
                  <SortLink label="Payee" href={sortHref('payee')} on={sort === 'payee'} desc={desc} /> · particulars
                </th>
                <th className="w-28 px-3 py-2 text-left font-medium xl:w-36" aria-sort={ariaSort('authority')}>
                  {af ? 'Classification' : 'Category'} · <SortLink label={t.authorityType} href={sortHref('authority')} on={sort === 'authority'} desc={desc} />
                </th>
                <th className="hidden w-32 px-3 py-2 text-left font-medium xl:table-cell">{af ? 'OFW beneficiary' : 'WFP program'}</th>
                <th className="w-28 px-3 py-2 text-right font-medium xl:w-[7.5rem]">Debit</th>
                <th className="w-28 px-3 py-2 text-right font-medium xl:w-[7.5rem]" aria-sort={ariaSort('credit')}>
                  <SortLink label="Credit" href={sortHref('credit')} on={sort === 'credit'} desc={desc} />
                </th>
                <th className="w-20 px-3 py-2 text-left font-medium xl:w-24" aria-sort={ariaSort('payor')}>
                  <SortLink label="Payor" href={sortHref('payor')} on={sort === 'payor'} desc={desc} /> · paid
                </th>
                <th className="w-10 px-3 py-2 text-left font-medium xl:w-12" title="Disbursement Voucher">DV</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const e = r.entry;
                const dv = dvFor(e);
                // cash received (a withdrawal) against cash paid out: a blue band, as on the Ledgers page
                const cashIn = !!r.debit && !r.credit;
                return (
                  <tr
                    key={e.id}
                    className={`border-b border-line/70 align-top transition-colors last:border-0 hover:bg-brand-soft/70 ${cashIn ? WITHDRAWAL_ROW : 'even:bg-sunken/60'}`}
                    style={e.status === 'POSTED' ? undefined : { boxShadow: `inset 3px 0 0 var(--${e.status === 'DRAFT' ? 'warn' : 'axis'})` }}
                  >
                    <td className="px-3 py-2">
                      <Link href={`/ledgers/${encodeURIComponent(e.id)}`} className="whitespace-nowrap hover:underline">{e.date}</Link>
                      {e.orNo && <div className="truncate text-xs text-muted" title={e.orNo}>OR {e.orNo}</div>}
                      <div className="-ml-1.5 mt-0.5"><EntryStatusTag status={e.status} provisional={isProvisional(e)} unassigned={isUnassigned(e)} /></div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="truncate font-medium" title={e.payee}>
                        {e.payee || (cashIn ? <span className={WITHDRAWAL_TAG}>{e.type === 'WITHDRAWAL' ? 'Withdrawal' : 'Cash received'}</span> : <span className="font-normal text-muted">—</span>)}
                      </div>
                      <div className="line-clamp-2 text-xs text-ink-2" title={e.particulars}>{e.particulars}</div>
                    </td>
                    <td className="px-3 py-2 break-words">
                      {af ? (
                        <>{r.group}{r.subgroup && <div className="text-xs text-muted">{r.subgroup}</div>}</>
                      ) : (
                        <>{r.category}{r.uacsCode && <div className="text-xs text-muted">{r.uacsCode}</div>}</>
                      )}
                      {e.authorityRef && <div className="text-xs text-muted">{e.authorityRef}</div>}
                    </td>
                    <td className="hidden px-3 py-2 text-xs break-words xl:table-cell">{af ? e.ofwBeneficiary : r.group}</td>
                    <td className={`px-3 py-2 text-right ${WITHDRAWAL_AMOUNT}`}>{r.debit && <Money cents={r.debit.amount} currency={ccy(r.debit.currency)} />}</td>
                    <td className="px-3 py-2 text-right">{r.credit && <Money cents={r.credit.amount} currency={ccy(r.credit.currency)} />}</td>
                    <td className="px-3 py-2 text-xs">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <PaidToggle id={e.id} payor={e.payor ?? ''} paid={e.paid ?? true} canChange={isAdmin} />
                        {e.payor && <span className="truncate" title={e.payor}>{e.payor}</span>}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {dv && <Link href={dv.path} className="underline hover:text-ink">DV</Link>}
                    </td>
                  </tr>
                );
              })}
              {!shown.length && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-ink-2">
                    {filtered ? (
                      <>No entries match this search. <Link href={config.path} className="underline hover:text-ink">Show them all</Link>.</>
                    ) : 'No entries yet.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pager page={page} pages={pages} href={pageHref} />
      </section>
    </div>
  );
}

const TONE = {
  vf: 'border-vf-line bg-vf-tint',
  regular: 'border-regular-line bg-regular-tint',
  plain: 'border-line bg-surface',
  owed: 'border-warn/30 bg-warn-soft',
} as const;

function Card({ label, tone = 'plain', action, children }: { label: string; tone?: keyof typeof TONE; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={`rounded-xl border p-4 ${TONE[tone]}`}>
      <div className="flex items-baseline justify-between gap-2 text-xs text-ink-2">{label}{action}</div>
      <div className="mt-1 space-y-0.5">{children}</div>
    </div>
  );
}
const Big = ({ children }: { children: React.ReactNode }) => <div className="text-xl font-semibold">{children}</div>;

/**
 * The local-currency cash broken down by the rate it was drawn at, oldest first — the order a payment takes it in
 * (§6), so staff can see how much is left at each rate. A lot that has gone negative is spending that ran ahead of
 * the draw at that rate; it is shown, not hidden, because these add up to the local cash above.
 */
function LocalByRate({ lots, cur }: { lots: Tracker['cashByLot']; cur: string }) {
  const local = lots.filter((l) => l.pool === 'COH-LOCAL');
  if (!local.length) return null;
  return (
    <div className="mt-1.5 space-y-0.5 border-t border-line/60 pt-1.5">
      <div className="text-[10.5px] tracking-wide text-muted uppercase">{cur} by rate</div>
      {local.map((l) => (
        <div key={`${l.authorityRef}|${l.rate}`} className="flex flex-wrap items-baseline justify-between gap-x-2 text-[11px]">
          <span className="text-ink-2">
            <span className="tabular">{l.rate ? formatRate(l.rate) : '—'}</span>
            <span className="ml-1.5 text-muted">{l.authorityRef || 'no authority'}</span>
          </span>
          <span className={`tabular ${l.available < 0 ? 'text-critical' : ''}`}>{formatCents(l.available)}</span>
        </div>
      ))}
    </div>
  );
}
const Line = ({ children, muted }: { children: React.ReactNode; muted?: boolean }) => (
  <div className={`flex flex-wrap items-baseline justify-between gap-x-2 text-xs ${muted ? 'text-muted' : 'text-ink-2'}`}>{children}</div>
);

function Breakdown({ title, b, dimensions, cur }: { title: string; b: SpendBreakdown; dimensions: { first: string; second: string }; cur: string }) {
  return (
    <div className="space-y-3 rounded-md border border-line p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium">{title}</h3>
        <span className="text-sm">
          Spent <Money cents={b.totalLocal} currency={cur} /> · <Money cents={b.totalUsd} /> <span className="text-xs text-muted">USD value</span>
        </span>
      </div>
      <Shares caption={`By ${dimensions.first.toLowerCase()}`} slices={b.byFirst} cur={cur} />
      <Shares caption={`By ${dimensions.second.toLowerCase()}`} slices={b.bySecond} cur={cur} />
    </div>
  );
}

function Shares({ caption, slices, cur }: { caption: string; slices: Slice[]; cur: string }) {
  if (!slices.length) return <p className="text-xs text-muted">{caption}: nothing spent.</p>;
  return (
    <table className="w-full text-xs">
      <caption className="pb-1 text-left text-ink-2">{caption}</caption>
      <tbody>
        {slices.map((s) => (
          <tr key={s.key || 'none'}>
            <td className="w-2/5 py-1 pr-2 align-middle">{s.name}</td>
            <td className="w-1/4 py-1 pr-2 align-middle">
              <div className="h-2 rounded-sm bg-grid" aria-hidden>
                <div className="h-2 rounded-sm bg-series-2" style={{ width: `${Math.min(100, Math.max(0, s.share * 100))}%` }} />
              </div>
            </td>
            <td className="py-1 pr-2 text-right align-middle tabular font-medium">{(s.share * 100).toFixed(1)}%</td>
            <td className="py-1 text-right align-middle tabular whitespace-nowrap text-ink-2">{s.local ? `${cur} ${formatCents(s.local)}` : ''} USD {formatCents(s.usd)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * The local hires of the sub-account and what the year should have cost: each person's
 * monthly service fee, counted for every month from January to the month chosen, whatever was actually paid. It
 * stands where the spending overview is on the other trackers. What was really paid is given beside the total, for
 * the sub-account as a whole — payments are not matched to people by name, which would guess.
 */
function LocalHires({ staff, months, spent, isAdmin, keep, cur }: {
  staff: LocalHireSummary; months: string[]; spent: SpendBreakdown; isAdmin: boolean; keep: Record<string, string>; cur: string;
}) {
  const local = (cents: number) => <Money cents={cents} currency={cur} />;
  const period = staff.months === 1 ? 'January' : `January – ${monthLong(staff.month).split(' ')[0]}`;
  return (
    <section aria-labelledby="staff" className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="staff" className="text-sm font-medium">Local hires — what the year should have cost, and what was paid</h2>
          <p className="text-xs text-muted">
            Monthly service fee × {staff.months} {staff.months === 1 ? 'month' : 'months'} ({period} {staff.month.slice(0, 4)}), as if today’s amounts had been paid since January. Someone who left is counted to the month they left.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <form className="flex items-end gap-2">
            {Object.entries(keep).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
            <label className="block text-xs text-ink-2">
              To the end of
              <select name="month" defaultValue={staff.month} className={FIELD}>
                {months.map((m) => <option key={m} value={m}>{monthLong(m)}</option>)}
              </select>
            </label>
            <button type="submit" className="rounded-md border border-line px-3 py-1.5 text-sm hover:border-axis">Show</button>
          </form>
          {isAdmin && <Link href="/settings/local-hires" className="pb-1.5 text-sm text-ink-2 underline hover:text-ink">Edit list</Link>}
        </div>
      </div>

      {staff.rows.length ? (
        <div className="overflow-x-auto rounded-md border border-line">
          <table className="w-full text-xs xl:text-sm">
            <thead className="bg-sunken text-[11px] tracking-wide text-ink-2 uppercase">
              <tr className="border-b border-line">
                <th className="px-3 py-2 text-left font-medium">Name</th>
                <th className="px-3 py-2 text-left font-medium">Status</th>
                <th className="hidden px-3 py-2 text-right font-medium md:table-cell">Basic salary</th>
                <th className="hidden px-3 py-2 text-right font-medium md:table-cell">Housing</th>
                <th className="hidden px-3 py-2 text-right font-medium md:table-cell">Medical</th>
                <th className="px-3 py-2 text-right font-medium">Monthly</th>
                <th className="px-3 py-2 text-right font-medium">Year to date</th>
                <th className="px-3 py-2 text-right font-medium">Disbursed</th>
                <th className="px-3 py-2 text-right font-medium" title="Year to date less disbursed">Balance</th>
              </tr>
            </thead>
            <tbody>
              {staff.rows.map((r) => (
                <tr key={r.name} className={`border-b border-line/70 last:border-0 ${r.active ? '' : 'text-muted'}`}>
                  <td className="px-3 py-2 font-medium">{r.name}</td>
                  <td className="px-3 py-2">
                    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${r.active ? 'bg-good-soft text-good' : 'bg-sunken text-ink-2'}`}>{r.active ? 'Active' : 'Inactive'}</span>
                    {r.left && <div className="mt-0.5 text-[11px] text-muted">left {monthLong(r.left)}</div>}
                  </td>
                  <td className="hidden px-3 py-2 text-right md:table-cell">{local(r.basic)}</td>
                  <td className="hidden px-3 py-2 text-right md:table-cell">{local(r.housing)}</td>
                  <td className="hidden px-3 py-2 text-right md:table-cell">{local(r.medical)}</td>
                  <td className="px-3 py-2 text-right">{local(r.monthly)}</td>
                  <td className="px-3 py-2 text-right">
                    {local(r.expectedYtd)}
                    {r.months !== staff.months && <div className="text-[11px] text-muted">{r.months} {r.months === 1 ? 'month' : 'months'}</div>}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {local(r.paid)}
                    <div className="text-[11px] text-muted">
                      {r.payments} {r.payments === 1 ? 'payment' : 'payments'}{r.paidUsd !== 0 && <> · plus <Money cents={r.paidUsd} /></>}
                    </div>
                  </td>
                  <td className={`px-3 py-2 text-right font-medium ${r.balance < 0 ? 'text-critical' : ''}`}>{local(r.balance)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-sunken/60 text-ink">
              <tr className="border-t border-line">
                <td className="px-3 py-2 font-medium" colSpan={2}>Active · {staff.active.count}</td>
                <td className="hidden md:table-cell" colSpan={3} />
                <td className="px-3 py-2 text-right">{local(staff.active.monthly)}</td>
                <td className="px-3 py-2 text-right">{local(staff.active.expectedYtd)}</td>
                <td className="px-3 py-2 text-right">{local(staff.active.paid)}</td>
                <td className={`px-3 py-2 text-right font-semibold ${staff.active.balance < 0 ? 'text-critical' : ''}`}>{local(staff.active.balance)}</td>
              </tr>
              {staff.inactive.count > 0 && (
                <tr className="border-t border-line/70 text-ink-2">
                  <td className="px-3 py-2" colSpan={2}>Inactive · {staff.inactive.count}</td>
                  <td className="hidden md:table-cell" colSpan={3} />
                  <td className="px-3 py-2 text-right">{local(staff.inactive.monthly)}</td>
                  <td className="px-3 py-2 text-right">{local(staff.inactive.expectedYtd)}</td>
                  <td className="px-3 py-2 text-right">{local(staff.inactive.paid)}</td>
                  <td className={`px-3 py-2 text-right ${staff.inactive.balance < 0 ? 'text-critical' : ''}`}>{local(staff.inactive.balance)}</td>
                </tr>
              )}
            </tfoot>
          </table>
        </div>
      ) : (
        <p className="text-sm text-ink-2">
          No one is listed for this sub-account yet.{isAdmin ? <> Paste the payslip sheet under <Link href="/settings/local-hires" className="underline hover:text-ink">Settings → Local hires</Link>.</> : ' Ask an Admin to add the payslip sheet.'}
        </p>
      )}

      <p className="text-xs text-ink-2">
        <span className="font-medium text-ink">Balance</span> = year to date less what was disbursed to the person: posted payments of this sub-account, {period}, whose payee is their name.
        A balance in red means more was paid than the year to date.
      </p>
      {staff.unmatched.count > 0 && (
        <p className="rounded-md border border-warn/40 bg-warn-soft/60 px-3 py-2 text-xs">
          <span className="font-medium">{staff.unmatched.count} {staff.unmatched.count === 1 ? 'payment is' : 'payments are'} not counted for anyone</span>
          {' '}— <Money cents={staff.unmatched.local} currency={cur} />{staff.unmatched.usd !== 0 && <> and <Money cents={staff.unmatched.usd} /></>}:
          the payee is not a name on the list. Payees: {staff.unmatched.payees.slice(0, 8).join(' · ')}{staff.unmatched.payees.length > 8 && ` · and ${staff.unmatched.payees.length - 8} more`}.
        </p>
      )}
      <p className="text-xs text-muted">
        Actually paid from this sub-account, {period}: <Money cents={spent.totalLocal} currency={cur} /> (<Money cents={spent.totalUsd} /> in USD value) — posted payments by transaction date, all payees.
        {staff.rows.some((r) => !r.active && !r.left) && ' An inactive person with no leaving month is counted for the whole period.'}
      </p>
    </section>
  );
}

/** A planned move, trimmed to what the panel shows. */
const restampRow = (c: RestampChange): RestampRow => ({
  id: c.id, date: c.date, payee: c.payee, amount: c.amount, pool: c.pool, from: c.from, to: c.to,
});
