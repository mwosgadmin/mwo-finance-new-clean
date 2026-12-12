'use client';

import { useState } from 'react';
import { BUTTON } from '@/components/form-message';
import { FIELD } from '@/components/ledger';
import { amt, dMonY, Paper } from '@/components/reports/paper';

interface Voucher {
  id: string;
  date: string;
  payee: string;
  orNo: string;
  particulars: string;
  amount: number;
  currency: string;
  accountTitle: string;
  uacsCode: string;
  draft: boolean;
}

interface Person {
  name: string;
  designation: string;
}

const B = 'border border-black';
const box = <span className="mr-1 inline-block w-3 text-center">☐</span>;

/**
 * Disbursement Voucher, COA Appendix 32, filled from one payment. Only the two signatories are asked for; their
 * defaults come from Names on reports and can be changed for this voucher (not saved). Print it or save it as PDF.
 */
export function DvSheet({ voucher: v, supervisor: supervisorDefault, agencyHead: headDefault }: { voucher: Voucher; supervisor: Person; agencyHead: Person }) {
  const [supervisor, setSupervisor] = useState(supervisorDefault);
  const [head, setHead] = useState(headDefault);
  const money = `${v.currency} ${amt(v.amount, true)}`;

  return (
    <div className="space-y-4">
      <div className="max-w-5xl space-y-3 print:hidden">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">Disbursement Voucher</h1>
            <p className="text-sm text-muted">{v.id}{v.draft ? ' · draft entry, not yet approved' : ''}</p>
          </div>
          <button type="button" onClick={() => window.print()} className={BUTTON}>Print / save as PDF</button>
        </div>
        <div className="grid gap-4 rounded-lg border border-line bg-surface p-4 sm:grid-cols-2">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">A. Supervisor</legend>
            <label className="block text-xs text-ink-2">Name
              <input value={supervisor.name} onChange={(e) => setSupervisor({ ...supervisor, name: e.target.value })} className={FIELD} />
            </label>
            <label className="block text-xs text-ink-2">Designation
              <input value={supervisor.designation} onChange={(e) => setSupervisor({ ...supervisor, designation: e.target.value })} className={FIELD} />
            </label>
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">D. Agency Head / Authorized Representative</legend>
            <label className="block text-xs text-ink-2">Printed name
              <input value={head.name} onChange={(e) => setHead({ ...head, name: e.target.value })} className={FIELD} />
            </label>
            <label className="block text-xs text-ink-2">Position
              <input value={head.designation} onChange={(e) => setHead({ ...head, designation: e.target.value })} className={FIELD} />
            </label>
          </fieldset>
        </div>
        <p className="text-xs text-muted">Changes here apply to this voucher only. The defaults are set in Reports → Names on reports.</p>
      </div>

      <Paper>
        {/* 180 mm wide inside A4's 10 mm margins; kept whole on one page (about 230 mm tall with normal particulars) */}
        <div className="dv-page mx-auto w-[180mm] max-w-full break-inside-avoid text-[11px] print:max-w-none">
          <div className="text-right italic">Appendix 32</div>
          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <td className={`${B} w-2/3 p-2 text-center`} rowSpan={3}>
                  <div className="font-bold">DEPARTMENT OF MIGRANT WORKERS</div>
                  <div>MIGRANT WORKERS OFFICE - SINGAPORE</div>
                  <div className="mt-2 text-[15px] font-bold tracking-wide">DISBURSEMENT VOUCHER</div>
                </td>
                <td className={`${B} p-1`}>Fund Cluster :</td>
              </tr>
              <tr><td className={`${B} p-1`}>Date : {dMonY(v.date)}</td></tr>
              <tr><td className={`${B} p-1`}>DV No. : {v.id}</td></tr>
            </tbody>
          </table>

          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <td className={`${B} w-28 p-1 font-bold`}>Mode of Payment</td>
                <td className={`${B} p-1`}>
                  <span className="mr-4">{box}MDS Check</span>
                  <span className="mr-4">{box}Commercial Check</span>
                  <span className="mr-4">{box}ADA</span>
                  <span>{box}Others (Please specify) ____________________</span>
                </td>
              </tr>
            </tbody>
          </table>

          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <td className={`${B} w-28 p-1 font-bold`}>Payee</td>
                <td className={`${B} p-1 font-bold`}>{v.payee}</td>
                <td className={`${B} w-40 p-1`}>TIN/Employee No.:</td>
                <td className={`${B} w-40 p-1`}>ORS/BURS No.:<div>{v.orNo}</div></td>
              </tr>
              <tr>
                <td className={`${B} p-1 font-bold`}>Address</td>
                <td className={`${B} p-1`} colSpan={3} />
              </tr>
            </tbody>
          </table>

          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={`${B} p-1`}>Particulars</th>
                <th className={`${B} w-28 p-1`}>Responsibility Center</th>
                <th className={`${B} w-24 p-1`}>MFO/PAP</th>
                <th className={`${B} w-32 p-1`}>Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className={`${B} h-28 p-2 align-top whitespace-pre-wrap`}>{v.particulars}</td>
                <td className={B} />
                <td className={B} />
                <td className={`${B} p-2 text-right align-top tabular`}>{money}</td>
              </tr>
              <tr>
                <td className={`${B} p-1 text-center font-bold`} colSpan={3}>Amount Due</td>
                <td className={`${B} p-1 text-right font-bold tabular`}>{money}</td>
              </tr>
            </tbody>
          </table>

          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <td className={`${B} w-6 p-1 align-top font-bold`}>A.</td>
                <td className={`${B} p-1`}>
                  Certified: Expenses/Cash Advance necessary, lawful and incurred under my direct supervision.
                  <div className="mx-auto mt-8 w-2/3 border-b border-black text-center">
                    <span className="font-bold uppercase">{supervisor.name}</span>
                    {supervisor.designation && <>, {supervisor.designation}</>}
                  </div>
                  <div className="text-center">Printed Name, Designation and Signature of Supervisor</div>
                </td>
              </tr>
              <tr>
                <td className={`${B} p-1 align-top font-bold`}>B.</td>
                <td className={`${B} p-1`}>
                  Accounting Entry:
                  <table className="mt-1 w-full border-collapse">
                    <thead>
                      <tr>
                        <th className={`${B} p-1`}>Account Title</th>
                        <th className={`${B} w-28 p-1`}>UACS Code</th>
                        <th className={`${B} w-28 p-1`}>Debit</th>
                        <th className={`${B} w-28 p-1`}>Credit</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className={`${B} p-1`}>{v.accountTitle}</td>
                        <td className={`${B} p-1`}>{v.uacsCode}</td>
                        <td className={`${B} p-1 text-right tabular`}>{money}</td>
                        <td className={B} />
                      </tr>
                      <tr>
                        <td className={`${B} p-1 pl-6`}>Advances for Operating Expenses</td>
                        <td className={`${B} p-1`}>19901010</td>
                        <td className={B} />
                        <td className={`${B} p-1 text-right tabular`}>{money}</td>
                      </tr>
                    </tbody>
                  </table>
                </td>
              </tr>
            </tbody>
          </table>

          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <td className={`${B} w-6 p-1 align-top font-bold`}>C.</td>
                <td className={`${B} w-[45%] p-1 align-top`}>
                  Certified:
                  <div className="mt-1">{box}Cash available</div>
                  <div>{box}Subject to Authority to Debit Account (when applicable)</div>
                  <div>{box}Supporting documents complete and amount claimed proper</div>
                </td>
                <td className={`${B} w-6 p-1 align-top font-bold`}>D.</td>
                <td className={`${B} p-1 align-top`}>
                  Approved for Payment
                  <div className="mt-3 pr-6 text-right font-bold tabular">{money}</div>
                </td>
              </tr>
              <SignRow label="Signature" />
              <SignRow label="Printed Name" right={<span className="font-bold uppercase">{head.name}</span>} />
              <SignRow
                label="Position"
                left={<span className="text-[10px]">Head, Accounting Unit/Authorized Representative</span>}
                right={<span>{head.designation}<span className="block text-[10px]">Agency Head/Authorized Representative</span></span>}
              />
              <SignRow label="Date" />
            </tbody>
          </table>

          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <td className={`${B} w-6 p-1 align-top font-bold`} rowSpan={4}>E.</td>
                <td className={`${B} p-1 font-bold`} colSpan={3}>Receipt of Payment</td>
                <td className={`${B} w-32 p-1`}>JEV No.</td>
              </tr>
              <tr>
                <td className={`${B} p-1`}>Check/ADA No. :</td>
                <td className={`${B} p-1`}>Date :</td>
                <td className={`${B} p-1`} colSpan={2}>Bank Name &amp; Account Number:</td>
              </tr>
              <tr>
                <td className={`${B} h-10 p-1 align-top`}>Signature :</td>
                <td className={`${B} p-1 align-top`}>Date :</td>
                <td className={`${B} p-1 align-top`} colSpan={2}>Printed Name:</td>
              </tr>
              <tr>
                <td className={`${B} p-1`} colSpan={4}>Official Receipt No. &amp; Date/Other Documents: {v.orNo}{v.orNo ? ` · ${dMonY(v.date)}` : ''}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Paper>
    </div>
  );
}

function SignRow({ label, left, right }: { label: string; left?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <tr>
      <td className={`${B} p-1`} colSpan={2}><span className="inline-block w-24 align-top">{label}</span>{left}</td>
      <td className={`${B} p-1`} colSpan={2}><span className="inline-block w-24 align-top">{label}</span>{right}</td>
    </tr>
  );
}
