import { sumCents, type Cents } from './money';
import type { CashLine, ReportData, ReportKind } from './reports';

export interface RegisterColumn {
  key: string;
  name: string;
}

/** LR-MOOE-CDReg breakdown columns, by UACS object code (§8.2). Used for every non-AF sub-account. */
export const MOOE_COLUMNS: readonly RegisterColumn[] = [
  { key: '5020101000', name: 'Traveling Expenses - Local' },
  { key: '5020102000', name: 'Traveling Expenses - Foreign' },
  { key: '5020301002', name: 'Office Supplies Expenses - Regular' },
  { key: '5020309000', name: 'Fuel, Oil and Lubricants Expenses' },
  { key: '5020399000', name: 'Other Supplies and Materials Expenses' },
  { key: '5020499000', name: 'Electricity Expenses' },
  { key: '5020501000', name: 'Postage and Courier Services' },
  { key: '5029903000', name: 'Representation Expenses' },
  { key: '5030104000', name: 'Bank Transaction Fee' },
  { key: '5029999000', name: 'Other Maintenance and Operating Expenses' },
];

/** LR-AF-CDReg breakdown columns, by AF column id (§8.2). AF-08 and anything else goes to OTHERS. */
export const AF_COLUMNS: readonly RegisterColumn[] = [
  { key: 'AF-01', name: 'Financial Assistance - Medical' },
  { key: 'AF-02', name: 'Financial Assistance - Quick AF' },
  { key: 'AF-03', name: 'Medical Assistance' },
  { key: 'AF-04', name: 'Legal Assistance' },
  { key: 'AF-05', name: 'Repatriation' },
  { key: 'AF-06', name: 'Operating Expenses' },
  { key: 'AF-07', name: 'Accommodation' },
];

export interface RegisterRow {
  lineId: string;
  date: string;
  /** DV/Payroll/Check No. = the Ledger reference; blank for a withdrawal, which is not a receipt */
  reference: string;
  /** the ADA / ADL the line is charged to; printed on bank-direct payments, which have no cash lot to show it */
  authorityRef?: string;
  orNo: string;
  payee: string;
  particulars: string;
  ofwBeneficiary: string;
  cashAdvance: Cents;
  payment: Cents;
  /** the payment in USD (a local-currency payment at the rate of the cash it came from) */
  paymentUsd?: Cents;
  uacsCode: string;
  /** running balance of the section's cash; null for payments made direct from the bank */
  balance: Cents | null;
  column: number | null;
  other: { description: string; uacsCode: string; amount: Cents } | null;
  direct: boolean;
}

export interface RegisterSection {
  currency: 'LOCAL' | 'USD';
  opening: Cents;
  rows: RegisterRow[];
  totalCashAdvance: Cents;
  totalPayment: Cents;
  /** the section's payments in USD; for the local section, each line at the rate of the cash it came from */
  totalPaymentUsd?: Cents;
  closing: Cents;
  columnTotals: Cents[];
  otherTotal: Cents;
  /** breakdown + OTHERS = payments */
  ok: boolean;
}

export interface CashDisbursementsRegister {
  fund: string;
  month: string;
  kind: ReportKind;
  columns: readonly RegisterColumn[];
  local: RegisterSection;
  usd: RegisterSection;
}

const typeLabel = (t: string) => t.replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase());

/**
 * The CDReg for a month. Lines go to the local-currency or USD section by the cash pool they move (not their
 * currency): local cash first, then USD cash, then payments made direct from the bank.
 */
export function cashDisbursementsRegister(data: ReportData): CashDisbursementsRegister {
  const af = data.kind === 'AF';
  const columns = af ? AF_COLUMNS : MOOE_COLUMNS;
  const columnOf = (l: CashLine): number | null => {
    const key = af ? l.uacsId : l.uacsCode;
    const i = columns.findIndex((c) => c.key === key);
    return i < 0 ? null : i;
  };

  const section = (currency: 'LOCAL' | 'USD', opening: Cents, lines: CashLine[], directLines: CashLine[]): RegisterSection => {
    const rows: RegisterRow[] = [];
    let balance = opening;
    const push = (l: CashLine, advance: Cents, payment: Cents, isDirect: boolean) => {
      if (!isDirect) balance += advance - payment;
      const column = payment ? columnOf(l) : null;
      const other = payment && column === null
        ? {
            description: l.type === 'FX_CONVERSION' ? `Converted to ${currency === 'LOCAL' ? 'USD' : data.currency || 'local currency'}` : l.category || typeLabel(l.type),
            uacsCode: af ? '' : l.uacsCode,
            amount: payment,
          }
        : null;
      rows.push({
        lineId: l.id, reference: l.type === 'WITHDRAWAL' ? '' : l.id, authorityRef: l.authorityRef,
        date: l.date, orNo: l.orNo, payee: l.payee, particulars: l.particulars, ofwBeneficiary: l.ofwBeneficiary,
        cashAdvance: advance, payment, paymentUsd: payment ? (currency === 'LOCAL' ? l.usdValue ?? 0 : payment) : 0,
        uacsCode: l.uacsCode, balance: isDirect ? null : balance, column, other, direct: isDirect,
      });
    };
    for (const l of lines) {
      if (currency === 'LOCAL' && (l.inLocal || l.outLocal)) push(l, l.inLocal, l.outLocal, false);
      if (currency === 'USD' && (l.inUsd || l.outUsd)) push(l, l.inUsd, l.outUsd, false);
    }
    for (const l of directLines) push(l, 0, l.outUsd, true);
    const columnTotals = columns.map((_, i) => sumCents(rows.filter((r) => r.column === i).map((r) => r.payment)));
    const otherTotal = sumCents(rows.map((r) => r.other?.amount ?? 0));
    const totalPayment = sumCents(rows.map((r) => r.payment));
    return {
      currency, opening, rows, totalCashAdvance: sumCents(rows.map((r) => r.cashAdvance)), totalPayment, closing: balance,
      totalPaymentUsd: sumCents(rows.map((r) => r.paymentUsd ?? 0)),
      columnTotals, otherTotal, ok: sumCents(columnTotals) + otherTotal === totalPayment,
    };
  };

  return {
    fund: data.fund, month: data.month, kind: data.kind, columns,
    local: section('LOCAL', data.openingLocal, data.cash, []),
    usd: section('USD', data.openingUsd, data.cash, data.direct),
  };
}
