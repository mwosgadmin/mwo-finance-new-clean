import Link from 'next/link';
import { getCurrencyLabel, getTimeZone } from '@/lib/dal/post';
import { notFound } from 'next/navigation';
import { accountLabeller, EntryStatusTag, isProvisional, isUnassigned, LedgerTabs, Money, sideLabel, typeLabel } from '@/components/ledger';
import { getBooks } from '@/lib/dal/books';
import { getEntryRecord } from '@/lib/dal/entries';
import { dvFor, entryDetail } from '@/lib/engine';
import { monthLong, rate, usd } from '@/lib/format';
import { BUTTON } from '@/components/form-message';
import { HistoryList, stamp } from '../history';
import { EntryActions } from './entry-actions';

export default async function EntryPage({ params }: { params: Promise<{ id: string }> }) {
  const id = decodeURIComponent((await params).id);
  const [books, record, tz, cur] = await Promise.all([getBooks(), getEntryRecord(id), getTimeZone(), getCurrencyLabel()]);
  const accountLabel = accountLabeller(books.accounts, cur);
  const detail = entryDetail(books, id);
  if (!detail || !record) notFound();
  const { entry: e, statement, siblings } = detail;
  const dv = dvFor(e);
  const { meta } = record;
  const fundName = (fund: string) => books.funds.find((f) => f.id === fund)?.name;
  const uacs = books.uacs.find((u) => u.id === e.uacsId);

  const fields: [string, React.ReactNode][] = [
    ['Date', e.date],
    ['Liquidation month', monthLong(e.month)],
    ['From', <SideValue key="from" fund={e.fromFund} account={e.fromAccount} name={fundName(e.fromFund)} />],
    ['To', <SideValue key="to" fund={e.toFund} account={e.toAccount} name={fundName(e.toFund)} />],
    ['Charged to', e.chargeFund && e.chargeFund !== e.fromFund && e.chargeFund !== e.toFund && `${e.chargeFund}${fundName(e.chargeFund) ? ` · ${fundName(e.chargeFund)}` : ''}`],
    ['ADA / ADL', e.authorityRef && <Link key="auth" href={`/ledgers?authority=${encodeURIComponent(e.authorityRef)}`} className="underline hover:text-ink">{e.authorityRef}</Link>],
    ['Amount', <Money key="amount" cents={e.amount} currency={e.currency === 'LOCAL' ? cur : e.currency} />],
    ['FX rate', e.fxRate ? `${rate(e.fxRate)} ${cur} per USD` : ''],
    ['USD', <Money key="usd" cents={e.usd} />],
    [cur, e.local !== null && e.currency !== 'LOCAL' ? <Money key="local" cents={e.local} currency={cur} /> : ''],
    ['OR no.', e.orNo],
    ['Payee', e.payee],
    ['Particulars', e.particulars],
    ['OFW beneficiary', e.ofwBeneficiary],
    ['UACS / AF column', uacs ? `${uacs.code ? `${uacs.code} · ` : ''}${uacs.name}` : e.uacsId],
    ['Program', e.programId],
    ['Document ref', e.docRef],
    ['Notes', e.notes],
  ];

  return (
    <div className="max-w-5xl space-y-5">
      <header className="space-y-3">
        <LedgerTabs active="transactions" />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Link href="/ledgers" className="text-xs text-ink-2 hover:underline">← Transactions</Link>
            <h1 className="mt-1 text-xl font-semibold">
              {typeLabel(e.type)} · <Money cents={e.amount} currency={e.currency === 'LOCAL' ? cur : e.currency} />
              <EntryStatusTag status={e.status} provisional={isProvisional(e)} unassigned={isUnassigned(e)} />
            </h1>
            <p className="font-mono text-sm text-muted">{e.id}</p>
          </div>
          <div className="flex flex-wrap items-start gap-2">
            {/* a DV only exists for a disbursement on a tracker sub-account, so the button appears only there */}
            {dv && <Link href={dv.path} className={BUTTON}>Issue DV</Link>}
            <EntryActions id={e.id} permissions={record.permissions} />
          </div>
        </div>
      </header>

      {e.status === 'DRAFT' && (
        <p className="rounded-lg border border-line bg-surface px-4 py-2.5 text-sm">
          <span aria-hidden className="mr-1.5 text-muted">●</span>
          Draft — waiting for an Admin to approve. It does not count in balances, checks or reports yet.
        </p>
      )}
      {e.status === 'VOID' && (
        <p className="rounded-lg border border-line bg-surface px-4 py-2.5 text-sm">Voided — it no longer counts anywhere. Its history is kept below.</p>
      )}

      <dl className="grid gap-x-6 rounded-lg border border-line bg-surface p-4 sm:grid-cols-[10rem_1fr]">
        {fields.filter(([, v]) => v !== '' && v !== null && v !== undefined && v !== false).map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="pt-2 text-xs text-ink-2 sm:py-1.5">{label}</dt>
            <dd className="pb-2 text-sm break-words sm:py-1.5">{value}</dd>
          </div>
        ))}
      </dl>

      <p className="text-xs text-muted">
        {meta.createdBy === 'import' ? 'Imported from the verified books' : `Entered by ${meta.createdBy} on ${stamp(meta.createdAt, tz)}`}
        {meta.approvedBy && meta.approvedAt && ` · posted by ${meta.approvedBy} on ${stamp(meta.approvedAt, tz)}`}
        {meta.updatedBy && meta.updatedAt && ` · last changed by ${meta.updatedBy} on ${stamp(meta.updatedAt, tz)}`}
      </p>

      {statement && (
        <section className="space-y-2">
          <h2 className="text-base font-semibold">Bank statement line</h2>
          <div className="rounded-lg border border-line bg-surface p-4 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span>{statement.date} · {accountLabel(statement.account)}</span>
              <span className="font-medium">
                {statement.credit ? <>credit <Money cents={statement.credit} /></> : <>debit <Money cents={statement.debit} /></>}
              </span>
            </div>
            <p className="mt-1 text-ink-2">{statement.description}</p>
            {statement.runningBalance !== null && <p className="mt-1 text-xs text-muted">Balance after: USD {usd(statement.runningBalance)}</p>}
            <Link href={`/ledgers/statements?account=${statement.account}&month=${statement.date.slice(0, 7)}`} className="mt-2 inline-block text-xs text-ink-2 underline hover:text-ink">
              See the {statement.date.slice(0, 7)} statement
            </Link>
          </div>
          {siblings.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-line bg-surface">
              <table className="w-full text-sm">
                <caption className="px-3 pt-2 text-left text-xs text-ink-2">Other entries posting this line</caption>
                <tbody>
                  {siblings.map((s) => (
                    <tr key={s.id} className="border-t border-line first:border-0">
                      <td className="px-3 py-2 whitespace-nowrap"><Link href={`/ledgers/${encodeURIComponent(s.id)}`} className="hover:underline">{s.id}</Link><EntryStatusTag status={s.status} /></td>
                      <td className="px-3 py-2 whitespace-nowrap">{typeLabel(s.type)}</td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap text-ink-2">{sideLabel(s.fromFund, s.fromAccount)} → {sideLabel(s.toFund, s.toAccount)}</td>
                      <td className="px-3 py-2 text-right"><Money cents={s.usd} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <HistoryList history={record.history} timeZone={tz} />
    </div>
  );
}

function SideValue({ fund, account, name }: { fund: string; account: string; name?: string }) {
  return (
    <span>
      {sideLabel(fund, account)}
      {name && <span className="ml-1 text-ink-2">· {name}</span>}
    </span>
  );
}
