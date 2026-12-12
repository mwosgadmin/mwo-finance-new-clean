import { lastDayOf } from '@/lib/engine/ledger';
import { formatCents } from '@/lib/engine/money';
import { monthLong, monthShort } from '@/lib/format';
import type { ReportNames } from '@/lib/reportNames';

/** "March 2026" */
export const monthName = monthLong;
/** "Mar" */
export const shortMonth = monthShort;
/** "1 - 31 March 2026" */
export const periodLabel = (month: string) => `1 - ${Number(lastDayOf(month).slice(8))} ${monthName(month)}`;
/** "31 March 2026" */
export const endLabel = (month: string) => `${Number(lastDayOf(month).slice(8))} ${monthName(month)}`;
/** "03/05/26" */
export const mmddyy = (date: string) => `${date.slice(5, 7)}/${date.slice(8, 10)}/${date.slice(2, 4)}`;
/** "05 Mar 2026" */
export const dMonY = (date: string) => `${date.slice(8, 10)} ${monthShort(date.slice(0, 7))} ${date.slice(0, 4)}`;

/** CERTIFIED CORRECT by the accountable officer: the CDRec, the Summary and the bank reconciliation (not the CDReg). */
export const certifiedByOfficer = (names: ReportNames) => ({ label: 'CERTIFIED CORRECT:', name: names.accountableOfficer, title: names.officerDesignation });

/** Amount for a report cell; blank for zero unless `zero` is set. */
export const amt = (cents: number | null | undefined, zero = false) => (cents === null || cents === undefined || (!cents && !zero) ? '' : formatCents(cents));

/** A sheet of paper: white and black in both themes, the app chrome hidden when printed. */
export function Paper({ landscape, children }: { landscape?: boolean; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto print:overflow-visible">
      <article
        className={`mx-auto w-fit min-w-full space-y-3 rounded-sm border border-line bg-white p-6 text-[11px] leading-snug text-black shadow-sm print:min-w-0 print:border-0 print:p-0 print:shadow-none ${landscape ? 'paper-landscape' : ''}`}
      >
        {children}
      </article>
    </div>
  );
}

export function DocHeader({ title, lines }: { title: string; lines: React.ReactNode[] }) {
  return (
    <header className="text-center">
      <h2 className="text-[13px] font-bold tracking-wide">{title}</h2>
      {lines.filter(Boolean).map((l, i) => <div key={i}>{l}</div>)}
    </header>
  );
}

/**
 * The same header, as a row inside a table's <thead> so it prints again at the top of every page a long table runs
 * onto (browsers repeat the head group). Screen keeps the plain header above the table instead.
 */
export function RepeatedHeader({ title, lines, colSpan }: { title: string; lines: React.ReactNode[]; colSpan: number }) {
  return (
    <tr className="hidden print:table-row">
      <th colSpan={colSpan} className="border-0 px-1 pt-1 pb-2 text-center font-normal">
        <div className="text-[13px] font-bold tracking-wide">{title}</div>
        {lines.filter(Boolean).map((l, i) => <div key={i}>{l}</div>)}
      </th>
    </tr>
  );
}

export function Signatures({ left, right }: { left?: { label: string; name: string; title: string }; right?: { label: string; name: string; title: string } }) {
  const block = (b?: { label: string; name: string; title: string }) => (
    b ? (
      <div className="w-64">
        <div>{b.label}</div>
        <div className="mt-8 border-b border-black pb-0.5 text-center font-bold uppercase">{b.name || ' '}</div>
        <div className="text-center">{b.title || 'Signature over Printed Name'}</div>
      </div>
    ) : <div className="w-64" />
  );
  return <div className="flex justify-between gap-8 pt-6 break-inside-avoid">{block(left)}{block(right)}</div>;
}

/** Table cell classes for the printed forms. */
export const TH = 'border border-black px-1 py-0.5 text-center align-middle font-bold';
export const TD = 'border border-black px-1 py-0.5 align-top';
export const NUM = 'border border-black px-1 py-0.5 text-right align-top tabular whitespace-nowrap';
