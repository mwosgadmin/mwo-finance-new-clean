/**
 * Names printed on reports and vouchers (rulebook §7.8: the disbursing officer is set per report, not per transaction).
 * Prepared by differs by fund (Labor Attaché, 15 Sep 2026): AKSYON Fund reports and vouchers are prepared by one
 * officer, MOOE and the other sub-accounts by another. The same person signs box A of that fund's Disbursement Voucher.
 */
export const REPORT_NAME_KEYS = [
  'entity', 'country', 'accountableOfficer', 'officerDesignation',
  'preparedByMooe', 'preparedByMooeDesignation', 'preparedByAf', 'preparedByAfDesignation',
  'preparedByAlt', 'preparedByAltDesignation',
  'certifiedBy', 'certifiedDesignation',
] as const;

export type ReportNameKey = (typeof REPORT_NAME_KEYS)[number];
export type ReportNames = Record<ReportNameKey, string>;

export const REPORT_NAME_LABEL: Record<ReportNameKey, { label: string; where: string }> = {
  entity: { label: 'Entity name', where: 'CDRec and CDReg headers' },
  country: { label: 'Country', where: 'Summary header' },
  accountableOfficer: { label: 'Accountable officer (Labor Attaché)', where: 'CDReg header; Certified correct on the CDRec, Summary and bank reconciliation; agency head on vouchers' },
  officerDesignation: { label: 'Official designation', where: 'under the accountable officer' },
  preparedByMooe: { label: 'Prepared by — MOOE and other sub-accounts', where: 'Prepared by on the CDRec; box A of MOOE Disbursement Vouchers' },
  preparedByMooeDesignation: { label: 'Their designation (MOOE)', where: 'under Prepared by (MOOE)' },
  preparedByAf: { label: 'Prepared by — AKSYON Fund', where: 'Prepared by on the AKSYON Fund CDRec; box A of AKSYON Fund Disbursement Vouchers' },
  preparedByAfDesignation: { label: 'Their designation (AKSYON Fund)', where: 'under Prepared by (AKSYON Fund)' },
  preparedByAlt: { label: 'Prepared by — other officer', where: 'offered in the Prepared by list when a report is made' },
  preparedByAltDesignation: { label: 'Their designation', where: 'under Prepared by (other officer)' },
  certifiedBy: { label: 'Certified correct by', where: 'Certified correct on the CDReg' },
  certifiedDesignation: { label: 'Their designation', where: 'under Certified correct on the CDReg' },
};

export const emptyReportNames = (): ReportNames => Object.fromEntries(REPORT_NAME_KEYS.map((k) => [k, ''])) as ReportNames;

/**
 * Who prepares a report or voucher for a fund type. Copies saved before the per-fund names kept a single
 * `preparedBy`; it is used when the per-fund name is missing.
 */
export interface Preparer {
  id: string;
  name: string;
  designation: string;
}

/**
 * Who may be named as Prepared by. The report asks before it is made; the fund's usual preparer is offered first
 * (Labor Attaché, 16 Sep 2026). Edit the people themselves on the Names page.
 */
export function preparers(names: ReportNames, kind: string): Preparer[] {
  const list: Preparer[] = [
    { id: 'mooe', name: names.preparedByMooe, designation: names.preparedByMooeDesignation },
    { id: 'af', name: names.preparedByAf, designation: names.preparedByAfDesignation },
    { id: 'alt', name: names.preparedByAlt, designation: names.preparedByAltDesignation },
    { id: 'officer', name: names.accountableOfficer, designation: names.officerDesignation },
  ].filter((p) => p.name);
  const first = kind === 'AF' ? 'af' : 'mooe';
  return [...list].sort((a, b) => (a.id === first ? -1 : b.id === first ? 1 : 0));
}

/** The report's names with Prepared by set to the chosen person (both funds, so whichever template prints uses it). */
export function withPreparer(names: ReportNames, id: string): ReportNames {
  const p = preparers(names, '').find((x) => x.id === id);
  if (!p) return names;
  return {
    ...names,
    preparedByMooe: p.name, preparedByMooeDesignation: p.designation,
    preparedByAf: p.name, preparedByAfDesignation: p.designation,
  };
}

export function preparedByFor(names: Partial<ReportNames> & { preparedBy?: string }, kind: string): { name: string; designation: string } {
  return kind === 'AF'
    ? { name: names.preparedByAf ?? names.preparedBy ?? '', designation: names.preparedByAfDesignation ?? '' }
    : { name: names.preparedByMooe ?? names.preparedBy ?? '', designation: names.preparedByMooeDesignation ?? '' };
}
