import Link from 'next/link';
import type { LedgerEntry } from '@/lib/engine';
import { formatCents } from '@/lib/engine/money';

export const FIELD = 'mt-1 block min-h-9 w-full rounded-md border border-axis bg-surface px-2.5 py-1.5 text-sm text-ink';

const TYPE_LABEL: Record<string, string> = { FX_CONVERSION: 'FX conversion', RETURN_TO_VF: 'Return to VF', OPENING_BALANCE: 'Opening balance' };
export const typeLabel = (type: string) => TYPE_LABEL[type] ?? type.charAt(0) + type.slice(1).toLowerCase().replace(/_/g, ' ');

/**
 * How accounts read on screen: "VF-BANK · VF Collection Fund" for the post's bank accounts (their names are set in
 * Settings → Accounts), "Cash on hand · SGD" for cash in the local currency.
 */
export function accountLabeller(accounts: readonly { id: string; name: string }[], currency: string): (account: string) => string {
  const names = new Map(accounts.map((a) => [a.id, a.name]));
  return (account) => {
    if (account === 'COH-LOCAL') return `Cash on hand · ${currency}`;
    if (account === 'COH-USD') return 'Cash on hand · USD';
    if (account === 'EXTERNAL') return 'Outside';
    const name = names.get(account);
    return name ? `${account} · ${name}` : account;
  };
}

/** "MOOE · COH-LOCAL"; the outside world shows as "Outside". */
export function sideLabel(fund: string, account: string): string {
  if (!account || account === 'EXTERNAL') return fund ? `${fund} · outside` : 'Outside';
  return fund ? `${fund} · ${account}` : account;
}

export function Money({ cents, currency = 'USD' }: { cents: number; currency?: string }) {
  return (
    <span className="tabular whitespace-nowrap">
      <span className="mr-1 text-[10px] text-muted">{currency}</span>{formatCents(cents)}
    </span>
  );
}

/**
 * Every entry shows its state (interface reference: "show state, not just data"): Draft needs action, Posted is quiet,
 * Void is struck through; Provisional rate when the FX rate is the payroll rate, not the one obtained (rulebook §6).
 */
export function EntryStatusTag({ status, provisional, unassigned }: { status: LedgerEntry['status']; provisional?: boolean; unassigned?: boolean }) {
  const base = 'ml-1.5 inline-flex items-center gap-1 rounded px-1.5 align-middle text-[10.5px] font-medium leading-4';
  const pill = `${base} whitespace-nowrap`;
  return (
    <>
      {status === 'DRAFT' && <span className={`${pill} bg-warn-soft text-warn`}><span aria-hidden>◌</span>Draft</span>}
      {status === 'POSTED' && <span className={`${pill} bg-good-soft text-good`}><span aria-hidden>✓</span>Posted</span>}
      {status === 'VOID' && <span className={`${pill} bg-sunken text-muted line-through`}>Void</span>}
      {/* the longest tag may wrap onto two lines in narrow table columns */}
      {/* no authority on it yet: recorded ahead of the cash that funds it, to be assigned later */}
      {unassigned && <span className={`${pill} bg-warn-soft text-warn`}><span aria-hidden>!</span>No authority</span>}
      {provisional && !unassigned && <span className={`${base} border border-dashed border-axis text-ink-2`}>Provisional rate</span>}
    </>
  );
}

export const isProvisional = (e: { notes: string }) => e.notes.includes('FX-PROVISIONAL');
/** Saved before the cash that funds it, so no authority has been put on it yet. */
export const isUnassigned = (e: { stamp?: string }) => e.stamp === 'UNASSIGNED';

export function FilterSelect({ name, label, value, options }: { name: string; label: string; value?: string; options: [string, string][] }) {
  return (
    <label className="block text-xs text-ink-2">
      {label}
      <select name={name} defaultValue={value ?? ''} className={FIELD}>
        <option value="">Any</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

export function LedgerTabs({ active }: { active: 'transactions' | 'statements' }) {
  const tab = (key: typeof active, href: string, label: string) => (
    <Link
      href={href}
      aria-current={active === key ? 'page' : undefined}
      className={`border-b-2 px-1 pb-2 text-sm ${active === key ? 'border-ink font-medium text-ink' : 'border-transparent text-ink-2 hover:text-ink'}`}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Ledgers" className="flex gap-5 border-b border-line">
      {tab('transactions', '/ledgers', 'Transactions')}
      {tab('statements', '/ledgers/statements', 'Bank statements')}
    </nav>
  );
}

/** Previous / next links for a paged list. */
export function Pager({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  if (pages <= 1) return null;
  const link = (p: number, label: string) => (
    <Link href={href(p)} className="rounded-md border border-line px-2.5 py-1 hover:border-axis">{label}</Link>
  );
  return (
    <nav aria-label="Pages" className="flex items-center justify-end gap-2 text-sm">
      {page > 1 ? link(page - 1, '← Previous') : null}
      <span className="text-ink-2">Page {page} of {pages}</span>
      {page < pages ? link(page + 1, 'Next →') : null}
    </nav>
  );
}

export type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;
export const firstParam = (v: string | string[] | undefined) => ((Array.isArray(v) ? v[0] : v) ?? '').trim();

/** A sortable column heading. The arrow shows only on the column in use, so it is obvious which one that is. */
export function SortLink({ label, href, on, desc }: { label: string; href: string; on: boolean; desc: boolean }) {
  return (
    <Link
      href={href}
      scroll={false}
      className={`inline-flex items-baseline gap-0.5 underline decoration-dotted underline-offset-2 hover:decoration-solid ${on ? 'text-ink' : ''}`}
      title={on ? `Sorted by ${label.toLowerCase()} — click to turn it around` : `Sort by ${label.toLowerCase()}`}
    >
      {label}
      <span aria-hidden className={on ? '' : 'invisible'}>{desc ? '↓' : '↑'}</span>
    </Link>
  );
}

/**
 * Back to the page as it first opens: no filters, no search, newest first. Always shown, so there is one obvious
 * way out of a view that has been narrowed down — the filters are remembered while moving around the site
 * (Labor Attaché, 2 Dec 2026), which makes it easy to forget one is on.
 */
export function ResetLink({ href, active }: { href: string; active: boolean }) {
  return (
    <Link
      href={href}
      title="Clear every filter, the search and the sort order"
      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-sm ${active ? 'border-warn/50 bg-warn-soft text-warn hover:border-warn' : 'border-line text-ink-2 hover:border-axis hover:text-ink'}`}
    >
      <svg aria-hidden viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5" />
      </svg>
      Reset
    </Link>
  );
}

/**
 * Rows that bring cash in from a bank carry a blue band, so a withdrawal never reads as a payment. Blue, not amber
 * (Labor Attaché, 3 Dec 2026): amber is the colour of drafts and warnings and should mean only "needs attention".
 */
export const WITHDRAWAL_ROW = 'bg-series-1-soft even:bg-series-1-soft';
export const WITHDRAWAL_TAG = 'inline-block rounded-full bg-series-1 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-white';
/** the amount of cash received, in the same blue */
export const WITHDRAWAL_AMOUNT = 'font-medium text-series-1';
