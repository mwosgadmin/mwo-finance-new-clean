import { snapshotCurrency } from '@/lib/engine/reportDocs';
import { afColumnLabel, type RegisterRow, type RegisterSection, type ReportSnapshot } from '@/lib/engine';
import type { ReportNames } from '@/lib/reportNames';
import { amt, DocHeader, mmddyy, monthName, NUM, Paper, RepeatedHeader, Signatures, TD, TH } from './paper';

type CDReg = Extract<ReportSnapshot, { type: 'CDREG' }>;

/**
 * CDReg (rulebook §8.2): local-currency section, then USD section with payments direct from the bank; breakdown + OTHERS = payments.
 * Both currencies sit in one table so their columns line up, and every row carries its own breakdown columns.
 * Particulars do not name the OFW (Labor Attaché, 16 Sep 2026).
 */
export function CDRegDocument({ r, names }: { r: CDReg; names: ReportNames }) {
  const reg = r.register;
  const af = reg.kind === 'AF';
  const cur = snapshotCurrency(r);
  const lead = af ? 7 : 8; // Date, DV, Payee, Particulars, Cash Advance, Payments, [UACS], Balance
  const others = af ? 2 : 3;
  const width = lead + reg.columns.length + others;
  // printable A4 landscape is ~1062px at 8mm margins; the table runs about 700px plus 81px a breakdown column.
  // Aim at 1010px so a long payee or description still has room.
  const printFit = Math.min(1, Math.round((1010 / (700 + 81 * reg.columns.length)) * 100) / 100).toFixed(2);

  const head = (
    <thead>
      <RepeatedHeader
        title={`CASH DISBURSEMENTS REGISTER — ${r.fundName.toUpperCase()}`}
        lines={[
          <b key="m">{monthName(r.month)}</b>,
          <span key="e">Entity Name: <b>{names.entity}</b> · Accountable Officer: <b>{names.accountableOfficer}</b>, {names.officerDesignation}</span>,
        ]}
        colSpan={width}
      />
      <tr>
        <th className={TH} rowSpan={2}>Date<br />(MM/DD/YY)</th>
        <th className={TH} rowSpan={2}>DV / Payroll / Check No.</th>
        <th className={TH} rowSpan={2}>Payee</th>
        <th className={TH} rowSpan={2}>Particulars</th>
        <th className={TH} colSpan={af ? 3 : 4}>Advances for Operating Expenses (19901010)</th>
        <th className={TH} colSpan={reg.columns.length}>BREAKDOWN OF PAYMENTS</th>
        <th className={TH} colSpan={others}>OTHERS</th>
      </tr>
      <tr>
        <th className={TH}>Cash Advance</th>
        <th className={TH}>Payments</th>
        {!af && <th className={TH}>UACS Code</th>}
        <th className={TH}>Balance</th>
        {/* AKSYON Fund columns print the classification only, never the AF-0x id */}
        {reg.columns.map((c) => (
          <th key={c.key} className={`${TH} font-normal`}>{af ? afColumnLabel(c.key) : <>{c.name}<br /><b className="text-[9px]">{c.key}</b></>}</th>
        ))}
        <th className={TH}>Account Description</th>
        {!af && <th className={TH}>UACS Object Code</th>}
        <th className={TH}>Amount</th>
      </tr>
    </thead>
  );

  const section = (s: RegisterSection) => {
    // direct bank payments come after the cash rows: one heading above the first of them
    const firstDirect = s.rows.findIndex((r) => r.direct);
    return (
      <tbody className="break-inside-auto">
        <tr><td className={`${TD} bg-sunken font-bold`} colSpan={width}>{s.currency} PAYMENTS</td></tr>
        <tr>
          <td className={TD} colSpan={3} />
          <td className={TD}>Balance forwarded ({s.currency} cash on hand)</td>
          <td className={NUM} colSpan={af ? 2 : 3} />
          <td className={NUM}>{amt(s.opening, true)}</td>
          <td className={NUM} colSpan={reg.columns.length + others} />
        </tr>
        {s.rows.map((row: RegisterRow, i) => {
          return [
            i === firstDirect && (
              <tr key={`${row.lineId}-divider`}><td className={`${TD} font-bold`} colSpan={width}>DIRECT BANK PAYMENTS/CHARGES</td></tr>
            ),
            <tr key={row.lineId} className="break-inside-avoid">
              <td className={`${TD} whitespace-nowrap`}>{mmddyy(row.date)}</td>
              {/* the Ledger reference is the DV number (Labor Attaché, 16 Sep 2026) */}
              <td className={TD}>{row.reference}</td>
              <td className={TD}>{row.payee}</td>
              {/* a bank-direct payment has no cash lot, so its ADA / ADL is named here (Labor Attaché, 12 Oct 2026) */}
              <td className={TD}>{row.particulars}{row.direct && row.authorityRef ? ` [${row.authorityRef}]` : ''}</td>
              <td className={NUM}>{amt(row.cashAdvance)}</td>
              <td className={NUM}>{amt(row.payment)}</td>
              {!af && <td className={TD}>{row.uacsCode}</td>}
              <td className={NUM}>{row.balance === null ? '' : amt(row.balance, true)}</td>
              {reg.columns.map((c, i) => <td key={c.key} className={NUM}>{row.column === i ? amt(row.payment) : ''}</td>)}
              <td className={TD}>{row.other?.description ?? ''}</td>
              {!af && <td className={TD}>{row.other?.uacsCode ?? ''}</td>}
              <td className={NUM}>{amt(row.other?.amount)}</td>
            </tr>,
          ];
        })}
        {!s.rows.length && (
          <tr><td className={`${TD} text-center`} colSpan={width}>No {s.currency} disbursements recorded for {monthName(reg.month)}.</td></tr>
        )}
        <tr className="font-bold">
          <td className={TD} colSpan={3} />
          <td className={TD}>TOTAL EXPENSES ({s.currency})</td>
          <td className={NUM}>{amt(s.totalCashAdvance, true)}</td>
          <td className={NUM}>{amt(s.totalPayment, true)}</td>
          {!af && <td className={TD} />}
          <td className={NUM}>{amt(s.closing, true)}</td>
          {s.columnTotals.map((t, i) => <td key={i} className={NUM}>{amt(t, true)}</td>)}
          <td className={TD}>SubTotal {s.ok ? '· OK' : '· CHECK'}</td>
          {!af && <td className={TD} />}
          <td className={NUM}>{amt(s.otherTotal, true)}</td>
        </tr>
      </tbody>
    );
  };

  const usd = (s: RegisterSection) => s.totalPaymentUsd ?? (s.currency === 'USD' ? s.totalPayment : 0);
  // local-currency payments convert at the rate of the cash each came from, so the rate printed is the one the month worked out at
  const localUsd = usd(reg.local);
  const rateUsed = localUsd ? `${cur} ${(reg.local.totalPayment / localUsd).toFixed(4)} = USD 1.0000` : '';

  return (
    <Paper landscape>
      {/* on screen above the table; in print it rides inside <thead> so it repeats on every page */}
      <div className="print:hidden">
        <DocHeader title={`CASH DISBURSEMENTS REGISTER — ${r.fundName.toUpperCase()}`} lines={[<b key="m">{monthName(r.month)}</b>]} />
      </div>
      <div className="flex flex-wrap justify-between gap-2 print:hidden">
        <div>Entity Name: <b>{names.entity}</b></div>
        <div className="text-right">
          <div>Name of Accountable Officer: <b>{names.accountableOfficer}</b></div>
          <div>Official Designation: <b>{names.officerDesignation}</b></div>
        </div>
      </div>

      {/* the register is wider than A4 landscape once the breakdown columns are in: shrink it to the page when printed */}
      <div className="print-fit" style={{ '--print-fit': printFit } as React.CSSProperties}>
        <table className="w-full border-collapse break-inside-auto">
          {head}
          {section(reg.local)}
          {section(reg.usd)}
        </table>
      </div>

      {/* total expenses for the month, both currencies in USD (Labor Attaché, 16 Sep 2026) */}
      <section className="break-inside-avoid">
        <table className="ml-auto w-[55%] border-collapse">
          <tbody>
            <tr>
              <td className={TD}>
                {cur} expenses — converted to USD
                {rateUsed && <span className="text-ink-2"> (at {rateUsed})</span>}
              </td>
              <td className={NUM}>{cur} {amt(reg.local.totalPayment, true)}</td>
              <td className={NUM}>USD {amt(localUsd, true)}</td>
            </tr>
            <tr>
              <td className={TD}>USD expenses</td>
              <td className={NUM} />
              <td className={NUM}>USD {amt(usd(reg.usd), true)}</td>
            </tr>
            <tr className="font-bold">
              <td className={TD}>TOTAL EXPENSES (USD)</td>
              <td className={NUM} />
              <td className={NUM}>USD {amt(localUsd + usd(reg.usd), true)}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <Signatures
        left={{ label: 'CERTIFIED CORRECT:', name: names.certifiedBy, title: names.certifiedDesignation }}
        // left blank to be signed by whoever receives it (Labor Attaché, 15 Sep 2026)
        right={{ label: 'RECEIVED BY:', name: '', title: 'Signature over Printed Name' }}
      />
    </Paper>
  );
}
