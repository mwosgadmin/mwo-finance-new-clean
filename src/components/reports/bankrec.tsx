import type { ReportSnapshot } from '@/lib/engine';
import type { ReportNames } from '@/lib/reportNames';
import { amt, DocHeader, endLabel, NUM, Paper, shortMonth, Signatures, TD, TH } from './paper';

type BankRec = Extract<ReportSnapshot, { type: 'BANKREC' }>;

/** The office's "Bank Recon" grid for one bank account (rulebook §9): 1 January to the month, per sub-account and month. */
export function BankRecDocument({ r, names }: { r: BankRec; names: ReportNames }) {
  const m = r.matrix;
  const pairCells = (deposit: (i: number) => number | null, withdrawal?: (i: number) => number | null, zero = true) =>
    m.months.map((month, i) => [
      <td key={`${month}-d`} className={NUM}>{amt(deposit(i), zero)}</td>,
      <td key={`${month}-w`} className={NUM}>{withdrawal ? amt(withdrawal(i), zero) : ''}</td>,
    ]);
  const summaryRow = (label: string, deposit: (i: number) => number | null, withdrawal?: (i: number) => number | null) => (
    <tr className="font-bold">
      <td className={TD} colSpan={2}>{label}</td>
      {pairCells(deposit, withdrawal)}
      <td className={NUM} />
    </tr>
  );

  return (
    <Paper landscape>
      <DocHeader
        title="BANK RECONCILIATION"
        lines={[
          <b key="a">
            {r.bank.name.toUpperCase()}{r.bank.accountNo ? ` — ACCOUNT NO. ${r.bank.accountNo}` : ''}
            {/* the kind, unless the account's own name already says it */}
            {r.bank.name.toLowerCase().includes(r.bank.kind.toLowerCase()) ? '' : ` (${r.bank.kind})`}
          </b>,
          `1 January - ${endLabel(r.month)}`,
        ]}
      />
      <table className="w-full border-collapse text-[9px]">
        <thead>
          <tr>
            <th className={TH} rowSpan={2}>Sub-account</th>
            <th className={TH} rowSpan={2}>Opening (1 Jan)</th>
            {m.months.map((month) => <th key={month} className={TH} colSpan={2}>{shortMonth(month)}</th>)}
            <th className={TH} rowSpan={2}>Balance</th>
          </tr>
          <tr>
            {m.months.map((month) => [
              <th key={`${month}-d`} className={TH}>Deposit</th>,
              <th key={`${month}-w`} className={TH}>Withdrawal</th>,
            ])}
          </tr>
        </thead>
        <tbody>
          {m.rows.map((row) => (
            <tr key={row.fund}>
              <td className={TD}>{row.name}</td>
              <td className={NUM}>{amt(row.opening, true)}</td>
              {pairCells((i) => row.deposits[i], (i) => row.withdrawals[i], false)}
              <td className={NUM}>{amt(row.balance, true)}</td>
            </tr>
          ))}
          {summaryRow('Starting Balance', (i) => m.starting[i])}
          {summaryRow('Subtotal', (i) => m.depositSubtotal[i], (i) => m.withdrawalSubtotal[i])}
          {summaryRow('Ending Balance', (i) => m.ending[i])}
          {summaryRow('Per bank statement', (i) => m.bank[i])}
          {summaryRow('Difference', (i) => m.difference[i])}
        </tbody>
      </table>
      <Signatures right={{ label: 'CERTIFIED CORRECT:', name: names.accountableOfficer, title: names.officerDesignation }} />
    </Paper>
  );
}
