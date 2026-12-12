import { snapshotCurrency } from '@/lib/engine/reportDocs';
import { afColumnLabel, type ReportSnapshot } from '@/lib/engine';
import type { ReportNames } from '@/lib/reportNames';
import { amt, DocHeader, monthName, NUM, Paper, Signatures, TD, TH } from './paper';

type Summary = Extract<ReportSnapshot, { type: 'SUMMARY' }>;

/** Summary of Cash Disbursements (rulebook §8.3): MOOE by UACS code, AKSYON Fund by AF column; at the form's rates. */
export function SummaryDocument({ r, names }: { r: Summary; names: ReportNames }) {
  const s = r.summary;
  const af = s.kind === 'AF';
  const cur = snapshotCurrency(r);
  return (
    <Paper>
      <DocHeader title="SUMMARY OF CASH DISBURSEMENTS" lines={[r.fundName]} />
      <div className="flex flex-wrap justify-between gap-2">
        <div>
          <div>COUNTRY: <b>{names.country}</b></div>
          <div>Period: <b>{monthName(r.month)}</b></div>
        </div>
        <div className="text-right">Conversion rate: {cur} {s.rates.localPerUsd.toFixed(4)} · USD 1.0000 · PHP {s.rates.phpPerUsd.toFixed(4)}</div>
      </div>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {!af && <th className={TH}>UACS Code</th>}
            <th className={TH}>{af ? 'Classification' : 'Expense Category'}</th>
            <th className={TH}>TOTAL {cur}</th>
            <th className={TH}>USD</th>
            <th className={TH}>USD Equivalent</th>
            <th className={TH}>PHP Total</th>
          </tr>
        </thead>
        <tbody>
          {s.lines.map((l) => (
            <tr key={`${l.key}-${l.flag ?? ''}`}>
              {!af && <td className={TD}>{l.code}</td>}
              {/* AKSYON Fund prints the classification, not the AF-0x column id */}
              <td className={TD}>{l.flag ? <i>{l.name}</i> : af ? afColumnLabel(l.key) || l.name : l.name}</td>
              <td className={NUM}>{amt(l.local, true)}</td>
              <td className={NUM}>{amt(l.usd, true)}</td>
              <td className={NUM}>{amt(l.usdEquivalent, true)}</td>
              <td className={NUM}>{amt(l.php, true)}</td>
            </tr>
          ))}
          <tr className="font-bold">
            <td className={TD} colSpan={af ? 1 : 2}>TOTAL</td>
            <td className={NUM}>{cur} {amt(s.totals.local, true)}</td>
            <td className={NUM}>USD {amt(s.totals.usd, true)}</td>
            <td className={NUM}>USD {amt(s.totals.usdEquivalent, true)}</td>
            <td className={NUM}>PHP {amt(s.totals.php, true)}</td>
          </tr>
        </tbody>
      </table>
      <Signatures right={{ label: 'CERTIFIED CORRECT:', name: names.accountableOfficer, title: names.officerDesignation }} />
    </Paper>
  );
}
