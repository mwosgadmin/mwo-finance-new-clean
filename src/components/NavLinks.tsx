'use client';

import { HandCoins, HeartHandshake, House, ReceiptText, ScanSearch, UsersRound, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useSyncExternalStore } from 'react';

/** icon: one of the inline line icons below, or a Lucide icon component (lucide.dev) */
type Item = { href: string; label: string; icon: keyof typeof ICONS | LucideIcon; soon?: boolean };

const MAIN: Item[] = [
  { href: '/', label: 'Overview', icon: 'home' },
  { href: '/accounts', label: 'Accounts', icon: 'wallet' },
  { href: '/ledgers', label: 'Ledgers', icon: 'list' },
  { href: '/reports', label: 'Reports', icon: 'doc' },
  { href: '/audit', label: 'Audit', icon: ScanSearch },
];
/** All an Auditor may open; the rest of the app redirects them here. */
const AUDIT_ONLY: Item[] = [{ href: '/audit', label: 'Audit', icon: ScanSearch }];
/** A sub-account tracker in the sidebar: the post's own sub-accounts, as set up in Settings → Sub-accounts. */
export type SubAccountLink = { href: string; label: string; category: string };
/** The icon of a sub-account follows its category. */
const CATEGORY_ICON: Record<string, LucideIcon> = { MOOE: HandCoins, AF: HeartHandshake, LOCAL_HIRE: UsersRound, OTHER: House };
const QUICK: Item[] = [
  { href: '/payables', label: 'Payables', icon: ReceiptText },
];
const ADMIN: Item[] = [{ href: '/settings', label: 'Settings', icon: 'cog' }];

// 16px line icons; stroke follows the text colour
const ICONS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  wallet: 'M3 7h15a3 3 0 0 1 3 3v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zm0 0 2-3h11M16 14h2',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  doc: 'M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zm0 0v5h5M9 13h6M9 17h6',
  cog: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-3a7.4 7.4 0 0 0-.1-1.3l2-1.6-2-3.4-2.4 1a7.3 7.3 0 0 0-2.2-1.3L14.3 3h-4l-.4 2.4a7.3 7.3 0 0 0-2.2 1.3l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.6l-2 1.6 2 3.4 2.4-1a7.3 7.3 0 0 0 2.2 1.3l.4 2.4h4l.4-2.4a7.3 7.3 0 0 0 2.2-1.3l2.4 1 2-3.4-2-1.6c.1-.4.1-.9.1-1.3z',
} as const;

function Icon({ name }: { name: Item['icon'] }) {
  if (typeof name !== 'string') {
    const Lucide = name;
    return <Lucide aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.8} />;
  }
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  );
}

const STORE = 'mwo-finance:filters';

/**
 * The filters a page was left with, so its sidebar link brings them back (Labor Attaché, 2 Dec 2026). Filters live
 * in the URL, so this only remembers the last query string of each top-level page, in sessionStorage: this tab,
 * this sitting, nothing sent to the server. Opening a page with no query — its Reset button — forgets it. The page
 * number is dropped: coming back to page 7 of a list that has since changed is more surprising than helpful.
 */
function useRememberedFilters(path: string): Record<string, string> {
  const params = useSearchParams();
  // the stored string is the state: read through useSyncExternalStore so the links follow it without an extra render pass
  const raw = useSyncExternalStore(subscribeFilters, readFilters, () => '{}');
  useEffect(() => {
    const q = new URLSearchParams(params.toString());
    q.delete('page');
    // a filter bar submits its untouched dropdowns as blanks: they are not filters
    for (const [k, v] of [...q]) if (!v) q.delete(k);
    const next = { ...parseFilters(readFilters()) };
    if (q.size) next[path] = `?${q}`; else delete next[path];
    try {
      sessionStorage.setItem(STORE, JSON.stringify(next));
    } catch { /* remembering is a convenience; the page works without it */ }
    window.dispatchEvent(new Event(STORE));
  }, [path, params]);
  return useMemo(() => parseFilters(raw), [raw]);
}

function readFilters(): string {
  try {
    return sessionStorage.getItem(STORE) ?? '{}';
  } catch {
    return '{}'; // private mode: nothing is remembered
  }
}

function parseFilters(raw: string): Record<string, string> {
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === 'object' ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function subscribeFilters(onChange: () => void): () => void {
  window.addEventListener(STORE, onChange);
  return () => window.removeEventListener(STORE, onChange);
}

/** Main pages, then quick links to the sub-account trackers, then Admin settings. The current page has a soft purple fill. */
export function NavLinks({ isAdmin, isAuditor = false, draftCount = 0, subAccounts = [] }: {
  isAdmin: boolean; isAuditor?: boolean; draftCount?: number; subAccounts?: SubAccountLink[];
}) {
  const path = usePathname();
  const remembered = useRememberedFilters(path);
  const isActive = (href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`));

  const link = (l: Item) => {
    const active = isActive(l.href);
    return (
      <Link
        key={l.href}
        // back to the page as it was left: its filters, search and sort (this tab only)
        href={l.href + (remembered[l.href] ?? '')}
        aria-current={active ? 'page' : undefined}
        // min-w-0 lets an item shrink to the sidebar; long labels wrap instead of pushing the item past its edge
        className={`flex min-w-0 items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors ${active ? 'bg-brand-soft font-semibold text-brand-ink' : 'text-ink-2 hover:bg-sunken hover:text-ink'}`}
      >
        <Icon name={l.icon} />
        <span className="min-w-0 flex-1 leading-snug">{l.label}</span>
        {l.href === '/ledgers' && draftCount > 0 && (
          <span className="shrink-0 rounded-full bg-warn-soft px-1.5 text-[11px] font-semibold text-warn" title={`${draftCount} drafts waiting for approval`}>
            {draftCount}
          </span>
        )}
        {l.soon && <span className="hidden shrink-0 rounded-full bg-sunken px-1.5 text-[10px] text-muted md:inline">soon</span>}
      </Link>
    );
  };
  const heading = (text: string) => (
    <div className="hidden px-2.5 pt-4 pb-1 text-[10.5px] font-semibold tracking-[0.12em] text-muted uppercase md:block">{text}</div>
  );

  // an Auditor gets the Audit view and nothing else: every other page sends them back to it
  if (isAuditor) {
    return (
      <nav aria-label="Main" className="-mx-2 flex flex-wrap gap-0.5 md:mx-0 md:flex-col">
        {AUDIT_ONLY.map(link)}
      </nav>
    );
  }

  return (
    <nav aria-label="Main" className="-mx-2 flex flex-wrap gap-0.5 md:mx-0 md:flex-col">
      {MAIN.map(link)}
      {subAccounts.length > 0 && heading('Sub-accounts')}
      {subAccounts.map((s) => link({ href: s.href, label: s.label, icon: CATEGORY_ICON[s.category] ?? House }))}
      {heading('Quick links')}
      {QUICK.map(link)}
      {isAdmin && (
        <>
          {heading('Admin')}
          {ADMIN.map(link)}
        </>
      )}
    </nav>
  );
}
