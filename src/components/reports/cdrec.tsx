import { snapshotCurrency } from '@/lib/engine/reportDocs';
import { afColumnLabel, type CashLine, type ReportSnapshot } from '@/lib/engine';
import { preparedByFor, type ReportNames } from '@/lib/reportNames';
import { amt, dMonY, DocHeader, endLabel, monthName, NUM, Paper, periodLabel, RepeatedHeader, Signatures, TD, TH } from './paper';

type CDRec = Extract<ReportSnapshot, { type: 'CDREC' }>;

/** "DV No. / OR No.": the Ledger reference is the DV number, with the OR number after it (Labor Attaché, 16 Sep 2026). */
// a withdrawal is not a receipt: no DV or OR number (Labor Attaché, 16 Sep 2026)
const reference = (l: CashLine) => (l.type === 'WITHDRAWAL' ? '' : [l.id, l.orNo].filter(Boolean).join(' / '));
// reports saved before classifications were kept on the line fall back to the AF column's classification
const classificationOf = (l: CashLine) => l.classification || afColumnLabel(l.uacsId) || l.category;
const particulars = (l: CashLine, af: boolean) => (af ? l.particulars : [l.particulars, l.ofwBeneficiary && `OFW: ${l.ofwBeneficiary}`].filter(Boolean).join(' | '));
/**
 * A payment made straight from the bank has no cash lot, so its authority is nowhere else on the page — the
 * cash-on-hand summary only covers cash. It is named beside the account it was paid from (Labor Attaché, 12 Oct 2026).
 */
const paidFrom = (l: CashLine) => [l.pool, l.authorityRef].filter(Boolean).join(' · ');

/** CDRec (rulebook §8.1): MOOE-CDRec layout, or AF-CDRec with the extra USD withdrawals and USD cash columns. */
export function CDRecDocument({ r, names }: { r: CDRec; names: ReportNames }) {
  const d = r.data;
  const af = d.kind === 'AF';
  const cur = snapshotCurrency(r);
  // running cash balances after each line: local = prev + local in − local paid; USD likewise (§8.1)
  const rows = d.cash.reduce<{ l: CashLine; local: number; usd: number }[]>((acc, l) => {
    const prev = acc.at(-1) ?? { local: d.openingLocal, usd: d.openingUsd };
    return [...acc, { l, local: prev.local + l.inLocal - l.outLocal, usd: prev.usd + l.inUsd - l.outUsd }];
  }, []);
  const local = rows.at(-1)?.local ?? d.openingLocal;
  const usd = rows.at(-1)?.usd ?? d.openingUsd;
  const sum = (f: (l: CashLine) => number, lines: CashLine[] = d.cash) => lines.reduce((a, l) => a + f(l), 0);
  const advance = (l: CashLine) => (af ? l.advanceUsd : l.advanceUsd || l.inUsd);
  const moneyCols = af ? 7 : 6;
  // AKSYON Fund prints the classification, not the AF-0x column id (no UACS code column)
  const lead = af ? 6 : 6;
  const rounding = d.fxRounding ?? 0;
  const movementsEnd = d.startUsd + d.receivedFromOutside - d.paidOut + rounding;
  const lotTotal = d.lots.reduce((a, l) => a + l.endUsd, 0) + d.banks.reduce((a, b) => a + b.end, 0);
  // only this sub-account's own authorities are totalled; one borrowed from another sub-account is noted below it
  const own = (d.authorities ?? []).filter((a) => a.own);
  const borrowed = (d.authorities ?? []).filter((a) => !a.own);
  const total = (f: (a: (typeof own)[number]) => number) => own.reduce((s, a) => s + f(a), 0);

  return (
    <Paper landscape>
      {/* on screen above the table; in print it rides inside <thead> so it repeats on every page */}
      <div className="print:hidden">
        <DocHeader
          title={`CASH DISBURSEMENTS RECORD — ${r.fundName.toUpperCase()}`}
          lines={[names.entity, <>Period covered: <b>{periodLabel(r.month)}</b></>]}
        />
      </div>

      <table className="w-full border-collapse">
        {/* AKSYON Fund: the OFW beneficiary takes 40% of the old particulars column, the details the other 60% */}
        {af && (
          <colgroup>
            <col style={{ width: '5%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '18%' }} />
            {Array.from({ length: moneyCols }, (_, i) => <col key={i} style={{ width: `${37 / moneyCols}%` }} />)}
          </colgroup>
        )}
        <thead>
          <RepeatedHeader
            title={`CASH DISBURSEMENTS RECORD — ${r.fundName.toUpperCase()}`}
            lines={[names.entity, <>Period covered: <b>{periodLabel(r.month)}</b></>]}
            colSpan={lead + moneyCols}
          />
          <tr>
            <th className={TH} rowSpan={2}>DATE</th>
            <th className={TH} rowSpan={2}>DV No. / OR No.</th>
            <th className={TH} rowSpan={2}>PAYEE</th>
            <th className={TH} rowSpan={2}>{af ? 'Classification' : 'Category'}</th>
            {!af && <th className={TH} rowSpan={2}>UACS Code</th>}
            {af && <th className={TH} rowSpan={2}>OFW BENEFICIARY</th>}
            <th className={TH} rowSpan={2}>DETAILS / PARTICULARS</th>
            <th className={TH}>ADVANCES</th>
            <th className={TH} colSpan={af ? 2 : 1}>WITHDRAWALS</th>
            <th className={TH} colSpan={2}>PAYMENT DETAILS</th>
            <th className={TH} colSpan={2}>{af ? 'CASH ON HAND' : 'BALANCE'}</th>
          </tr>
          <tr>
            <th className={TH}>USD</th>
            <th className={TH}>{cur}</th>
            {af && <th className={TH}>USD</th>}
            <th className={TH}>CR ({cur})</th>
            <th className={TH}>CR (USD)</th>
            <th className={TH}>Cash on Hand {cur}</th>
            <th className={TH}>{af ? 'Cash on Hand USD' : 'Balance USD'}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className={TD} colSpan={lead}><b>Total forwarded balance</b></td>
            <td className={NUM} colSpan={moneyCols - 2} />
            <td className={NUM}>{amt(d.openingLocal, true)}</td>
            <td className={NUM}>{amt(d.openingUsd, true)}</td>
          </tr>
          {rows.map(({ l, local: s, usd: u }) => (
            <tr key={l.id}>
              <td className={`${TD} whitespace-nowrap`}>{dMonY(l.date)}</td>
              <td className={`${TD} text-[9px] whitespace-nowrap`}>{reference(l)}</td>
              <td className={TD}>{l.payee}</td>
              <td className={TD}>{af ? classificationOf(l) : l.category}</td>
              {!af && <td className={TD}>{l.uacsCode}</td>}
              {af && <td className={TD}>{l.ofwBeneficiary}</td>}
              <td className={TD}>{particulars(l, af)}</td>
              <td className={NUM}>{amt(advance(l))}</td>
              <td className={NUM}>{amt(l.inLocal)}</td>
              {af && <td className={NUM}>{amt(l.inUsd)}</td>}
              <td className={NUM}>{amt(l.outLocal)}</td>
              <td className={NUM}>{amt(l.outUsd)}</td>
              <td className={NUM}>{amt(s, true)}</td>
              <td className={NUM}>{amt(u, true)}</td>
            </tr>
          ))}
          {d.direct.length > 0 && (
            <tr><td className={`${TD} font-bold`} colSpan={lead + moneyCols}>DIRECT BANK PAYMENTS/CHARGES</td></tr>
          )}
          {d.direct.map((l) => (
            <tr key={l.id}>
              <td className={`${TD} whitespace-nowrap`}>{dMonY(l.date)}</td>
              <td className={`${TD} text-[9px] whitespace-nowrap`}>{reference(l)}</td>
              <td className={TD}>{l.payee}</td>
              <td className={TD}>{af ? classificationOf(l) : l.category}</td>
              {!af && <td className={TD}>{l.uacsCode}</td>}
              {af && <td className={TD}>{l.ofwBeneficiary}</td>}
              <td className={TD}>{particulars(l, af)} [{paidFrom(l)}]</td>
              <td className={NUM} colSpan={af ? 4 : 3} />
              <td className={NUM}>{amt(l.outUsd)}</td>
              <td className={NUM} colSpan={2} />
            </tr>
          ))}
          <tr className="font-bold">
            <td className={TD} colSpan={lead}>TOTAL</td>
            <td className={NUM}>{amt(sum(advance), true)}</td>
            <td className={NUM}>{amt(sum((l) => l.inLocal), true)}</td>
            {af && <td className={NUM}>{amt(sum((l) => l.inUsd), true)}</td>}
            <td className={NUM}>{amt(sum((l) => l.outLocal), true)}</td>
            <td className={NUM}>{amt(sum((l) => l.outUsd) + sum((l) => l.outUsd, d.direct), true)}</td>
            <td className={NUM}>{amt(local, true)}</td>
            <td className={NUM}>{amt(usd, true)}</td>
          </tr>
        </tbody>
      </table>

      <section className="break-inside-avoid">
        <table className="ml-auto w-[70%] border-collapse">
          <thead>
            <tr><th className={`${TH} text-left`} colSpan={7}>SUMMARY — {r.fundName}, {monthName(r.month)}</th></tr>
            <tr>
              <th className={`${TH} text-left`}>Cash on hand, by withdrawal (authority and rate)</th>
              <th className={TH}>Start</th>
              <th className={TH}>+ Received</th>
              <th className={TH}>− Spent / out</th>
              <th className={TH}>End</th>
              <th className={TH}>Rate</th>
              <th className={TH}>End (USD)</th>
            </tr>
          </thead>
          <tbody>
            {d.lots.map((l) => {
              const isLocal = l.pool === 'COH-LOCAL';
              const label = `${isLocal ? `${cur} cash` : l.pool === 'COH-USD' ? 'USD cash' : l.pool} — ${l.authorityRef || 'no authority'}${isLocal && l.rate ? ` @ ${l.rate.toFixed(4)}` : ''}`;
              return (
                <tr key={`${l.pool}${l.authorityRef}${l.rate}`}>
                  <td className={TD}>{label}</td>
                  <td className={NUM}>{amt(l.start, true)}</td>
                  <td className={NUM}>{amt(l.received, true)}</td>
                  <td className={NUM}>{amt(l.out, true)}</td>
                  <td className={NUM}>{amt(l.end, true)}</td>
                  <td className={NUM}>{isLocal && l.rate ? l.rate.toFixed(4) : ''}</td>
                  <td className={NUM}>{amt(l.endUsd, true)}</td>
                </tr>
              );
            })}
            {d.lots.filter((l) => l.residue).map((l) => (
              <tr key={`residue-${l.authorityRef}${l.rate}`}>
                <td className={`${TD} italic`} colSpan={7}>
                  {cur} cash — {l.authorityRef || 'no authority'}{l.rate ? ` @ ${l.rate.toFixed(4)}` : ''}: rounding residue of {cur} {amt(l.residue, true)} taken
                  out of cash on hand (not a transaction)
                </td>
              </tr>
            ))}
            {d.banks.map((b) => (
              <tr key={b.account}>
                <td className={TD}>Bank — {b.account} sub-account (USD)</td>
                <td className={NUM}>{amt(b.start, true)}</td>
                <td className={NUM}>{amt(b.received, true)}</td>
                <td className={NUM}>{amt(b.out, true)}</td>
                <td className={NUM}>{amt(b.end, true)}</td>
                <td className={NUM} />
                <td className={NUM}>{amt(b.end, true)}</td>
              </tr>
            ))}
            <tr className="font-bold">
              <td className={TD} colSpan={6}>{r.fundName} — balance as of {endLabel(r.month)} (USD)</td>
              <td className={NUM}>{amt(lotTotal, true)}</td>
            </tr>
            <tr><td className={TD} colSpan={6}>Balance at the start of the month (USD)</td><td className={NUM}>{amt(d.startUsd, true)}</td></tr>
            <tr><td className={TD} colSpan={6}>Add: advances and other money received from outside the sub-account</td><td className={NUM}>{amt(d.receivedFromOutside, true)}</td></tr>
            <tr><td className={TD} colSpan={6}>Less: expenses and other payments out of the sub-account</td><td className={NUM}>{amt(d.paidOut, true)}</td></tr>
            {/* the FX rounding and the zero-difference check are ours to watch, not the reader's: on screen, not in print
                (Labor Attaché, 12 Oct 2026) */}
            {rounding !== 0 && (
              <tr className="print:hidden"><td className={`${TD} italic`} colSpan={6}>Add / (less): FX rounding — each {cur} line converted to USD on its own (not a transaction)</td><td className={NUM}>{amt(rounding, true)}</td></tr>
            )}
            <tr className="font-bold"><td className={TD} colSpan={6}>Balance at the end of the month, per the movements (USD)</td><td className={NUM}>{amt(movementsEnd, true)}</td></tr>
            <tr className="font-bold print:hidden"><td className={TD} colSpan={6}>Difference to the balance above (should be 0.00)</td><td className={NUM}>{amt(lotTotal - movementsEnd, true)}</td></tr>
          </tbody>
        </table>
      </section>

      {/* what each ADA / ADL still has left to draw: undrawn ADL money sits in the VF pool and undrawn ADA money in
          the Regular Fund, so it is on neither the cash table nor the cash-on-hand summary. */}
      {d.authorities && d.authorities.length > 0 && (
        <section className="break-inside-avoid">
          <table className="w-full border-collapse">
            <thead>
              <tr><th className={`${TH} text-left`} colSpan={4}>AUTHORITY — {r.fundName}, as of {endLabel(r.month)}</th></tr>
              <tr>
                <th className={`${TH} text-left`}>Authorities</th>
                <th className={TH}>Utilized</th>
                <th className={TH}>Cash on Hand</th>
                {/* the undrawn part of the authority is literally still sitting in the bank (Labor Attaché, 12 Oct 2026) */}
                <th className={TH}>Bank Balance</th>
              </tr>
            </thead>
            <tbody>
              {own.map((a) => (
                <tr key={a.ref}>
                  <td className={TD}>{a.ref}</td>
                  <td className={NUM}>{amt(a.utilized, true)}</td>
                  <td className={NUM}>{amt(a.cashOnHand, true)}</td>
                  <td className={NUM}>{amt(a.unwithdrawn, true)}</td>
                </tr>
              ))}
              <tr className="font-bold">
                <td className={TD}>TOTAL</td>
                <td className={NUM}>{amt(total((a) => a.utilized), true)}</td>
                <td className={NUM}>{amt(total((a) => a.cashOnHand), true)}</td>
                <td className={NUM}>{amt(total((a) => a.unwithdrawn), true)}</td>
              </tr>
              {/* another sub-account's authority that paid for something here this month: noted, not totalled */}
              {borrowed.map((a) => (
                <tr key={a.ref}>
                  <td className={`${TD} italic`} colSpan={3}>
                    Also charged this month to <b>{a.ref}</b>, which belongs to another sub-account — its balance is
                    reported there
                  </td>
                  <td className={NUM}>{amt(a.chargedThisMonth)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-[9px]">
            Bank balance is the part of the authority not yet drawn. It is still in the bank — the Regular Fund for an
            ADA, the VF Collection Fund for an ADL — not with this sub-account, so it is not part of the cash on hand above.
          </p>
        </section>
      )}

      <Signatures
        left={{ label: 'PREPARED BY:', name: preparedByFor(names, d.kind).name, title: preparedByFor(names, d.kind).designation || 'Disbursing Officer' }}
        right={{ label: 'CERTIFIED CORRECT:', name: names.accountableOfficer, title: names.officerDesignation }}
      />
    </Paper>
  );
}
