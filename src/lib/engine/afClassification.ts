/**
 * AKSYON Fund classifications on the AKSYON Fund trackers, and the AF column each goes to on the CDReg and the
 * Summary (rulebook §8.2–8.3). Decided by the Labor Attaché, 15 Sep 2026:
 *   every Financial Assistance subclassification → AF-01 FA–Medical; Operating › Accommodation → AF-07 Accommodation;
 *   Repatriation added as its own classification → AF-05.
 */
export interface AfClassification {
  id: string;
  name: string;
  /** AF column for the classification */
  uacsId: string;
  subclassifications: readonly string[];
  /** subclassifications that go to a different AF column */
  subColumn?: Readonly<Record<string, string>>;
}

export const AF_CLASSIFICATIONS: readonly AfClassification[] = [
  { id: 'QUICK_AF', name: 'Quick AF', uacsId: 'AF-02', subclassifications: [] },
  {
    id: 'FINANCIAL',
    name: 'Financial Assistance',
    uacsId: 'AF-01',
    subclassifications: [
      'Displacement', 'Contract Violation/Illegal Recruitment', 'Pending Case', 'Medical Case', 'NOK of OFW who died',
      'Abuse/Maltreatment/Exploitation', 'Others',
    ],
  },
  { id: 'MEDICAL', name: 'Medical Assistance', uacsId: 'AF-03', subclassifications: [] },
  {
    id: 'OPERATING',
    name: 'Operating Expenses',
    uacsId: 'AF-06',
    subclassifications: ['Transportation', 'Accommodation', 'Food', 'Notarial Expense', 'Others'],
    subColumn: { Accommodation: 'AF-07' },
  },
  { id: 'LEGAL', name: 'Legal Assistance', uacsId: 'AF-04', subclassifications: ['Representation', 'Consultation', 'Retainer Fees'] },
  { id: 'REPATRIATION', name: 'Repatriation', uacsId: 'AF-05', subclassifications: [] },
];

export const afClassification = (id: string) => AF_CLASSIFICATIONS.find((c) => c.id === id);

/** The AF column for a classification and subclassification, or null when the pair is not valid. */
export function afColumnFor(classificationId: string, subclassification: string): string | null {
  const c = afClassification(classificationId);
  if (!c) return null;
  if (c.subclassifications.length ? !c.subclassifications.includes(subclassification) : subclassification !== '') return null;
  return c.subColumn?.[subclassification] ?? c.uacsId;
}

/** For entries entered before classifications existed: the classification their AF column stands for. */
const FROM_COLUMN: Record<string, { classification: string; subclassification: string }> = {
  'AF-01': { classification: 'FINANCIAL', subclassification: '' },
  'AF-02': { classification: 'QUICK_AF', subclassification: '' },
  'AF-03': { classification: 'MEDICAL', subclassification: '' },
  'AF-04': { classification: 'LEGAL', subclassification: '' },
  'AF-05': { classification: 'REPATRIATION', subclassification: '' },
  'AF-06': { classification: 'OPERATING', subclassification: '' },
  'AF-07': { classification: 'OPERATING', subclassification: 'Accommodation' },
};

/** Classification of an entry: as entered, else read from its AF column. */
export function entryAfClassification(e: { classification?: string; subclassification?: string; uacsId: string }) {
  if (e.classification) return { classification: e.classification, subclassification: e.subclassification ?? '' };
  return FROM_COLUMN[e.uacsId] ?? { classification: '', subclassification: '' };
}

export const afClassificationName = (id: string) => afClassification(id)?.name ?? (id ? id : 'Unclassified');

/**
 * What reports print for an AF column: the classification it stands for, never the AF-0x id (Labor Attaché,
 * 15 Sep 2026). Anything that is not an AF column is returned as given.
 */
const COLUMN_LABEL: Record<string, string> = {
  'AF-01': 'Financial Assistance',
  'AF-02': 'Quick AF',
  'AF-03': 'Medical Assistance',
  'AF-04': 'Legal Assistance',
  'AF-05': 'Repatriation',
  'AF-06': 'Operating Expenses',
  'AF-07': 'Accommodation',
};
export const afColumnLabel = (uacsId: string) => COLUMN_LABEL[uacsId] ?? '';

/** "Financial Assistance – Displacement" for an entry; '' when it has no AF classification. */
export function afClassificationLabel(e: { classification?: string; subclassification?: string; uacsId: string }): string {
  const { classification, subclassification } = entryAfClassification(e);
  const c = afClassification(classification);
  if (!c) return afColumnLabel(e.uacsId);
  // a subclassification with a column of its own is named by that column alone, e.g. Accommodation
  const column = afColumnFor(classification, subclassification);
  if (column && column !== c.uacsId) return afColumnLabel(column);
  return subclassification ? `${c.name} – ${subclassification}` : c.name;
}
