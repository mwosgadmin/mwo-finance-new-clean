import Link from 'next/link';
import { AuditYearPicker } from './audit-year';
import { PrintButton } from './print-button';

export interface AuditTab {
  fund: string;
  name: string;
}

/**
 * The head of a printed Audit page. Hidden on screen, where the page already has its own heading and the tabs say
 * where you are; on paper there is no chrome, so the sheet has to name itself. No signatories: the Audit view is
 * figures, not a filed document.
 */
export function AuditPrintHeader({ post, title, lines }: { post: string; title: string; lines: readonly string[] }) {
  return (
    <header className="hidden text-center text-black print:block">
      <div className="text-[13px] font-bold tracking-wide uppercase">{post}</div>
      <div className="mt-0.5 text-[12px] font-bold uppercase">{title}</div>
      {lines.filter(Boolean).map((l) => <div key={l} className="text-[10px]">{l}</div>)}
    </header>
  );
}

/**
 * The Audit view's navigation: a Summary tab and one tab per sub-account, with the
 * year dropdown above them. Every tab link carries the chosen year, so moving between sub-accounts keeps it even
 * before the session cookie is read.
 */
export function AuditTabs({
  tabs, active, year, years,
}: {
  tabs: readonly AuditTab[];
  /** the fund of the open tab, or 'summary' */
  active: string;
  year: string;
  years: readonly string[];
}) {
  const path = active === 'summary' ? '/audit' : `/audit/${encodeURIComponent(active)}`;
  const link = (key: string, href: string, label: string, title?: string) => {
    const on = active === key;
    return (
      <Link
        key={key}
        href={`${href}?year=${year}`}
        aria-current={on ? 'page' : undefined}
        title={title}
        className={`shrink-0 border-b-2 px-1 pb-2 text-sm whitespace-nowrap ${on ? 'border-ink font-medium text-ink' : 'border-transparent text-ink-2 hover:text-ink'}`}
      >
        {label}
      </Link>
    );
  };
  return (
    <div className="space-y-3 print:hidden">
      <AuditYearPicker years={years} current={year} path={path} />
      {/* 13 sub-accounts plus Summary: the strip scrolls sideways rather than wrapping into a block of links */}
      <nav aria-label="Audit" className="flex gap-5 overflow-x-auto border-b border-line">
        {link('summary', '/audit', 'Summary')}
        {tabs.map((t) => link(t.fund, `/audit/${encodeURIComponent(t.fund)}`, t.name, t.fund))}
      </nav>
    </div>
  );
}

/** The head of every Audit page: the printed header, the title with its print button, and the tabs. */
export function AuditHead({ post, print, title, subtitle, tabs, active, year, years }: {
  post: string;
  /** the title and lines the printed sheet names itself with */
  print: { title: string; lines: readonly string[] };
  title: string;
  subtitle: string;
  tabs: readonly AuditTab[];
  active: string;
  year: string;
  years: readonly string[];
}) {
  return (
    <>
      <AuditPrintHeader post={post} title={print.title} lines={print.lines} />
      <header className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
          <div>
            <h1 className="text-xl font-semibold">{title}</h1>
            <p className="text-sm text-muted">{subtitle}</p>
          </div>
          <PrintButton className="print:hidden" />
        </div>
        <AuditTabs tabs={tabs} active={active} year={year} years={years} />
      </header>
    </>
  );
}
