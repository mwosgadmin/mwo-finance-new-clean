/** Saved reports and the names printed on them. */
import { and, desc, eq, inArray } from 'drizzle-orm';
import type { ReportSnapshot, ReportType } from '../engine/reportDocs';
import { emptyReportNames, REPORT_NAME_KEYS, type ReportNames } from '../reportNames';
import type { Db } from './client';
import { appSettings, reports } from './schema';

export type ReportStatus = 'SAVED' | 'SUBMITTED' | 'SUPERSEDED';

export interface ReportParams {
  /** Summary: local currency per USD */
  localPerUsd?: number;
  phpPerUsd?: number;
  names: ReportNames;
}

export interface SavedReportSummary {
  id: string;
  type: ReportType;
  fund: string;
  month: string;
  status: ReportStatus;
  generatedBy: string;
  generatedAt: Date;
  submittedBy: string;
  submittedAt: Date | null;
}

export interface SavedReport extends SavedReportSummary {
  params: ReportParams;
  snapshot: ReportSnapshot;
}

const summaryColumns = {
  id: reports.id, type: reports.type, fund: reports.fund, month: reports.month, status: reports.status, generatedBy: reports.generatedBy,
  generatedAt: reports.generatedAt, submittedBy: reports.submittedBy, submittedAt: reports.submittedAt,
};

export async function readReportNames(db: Db): Promise<ReportNames> {
  const names = emptyReportNames();
  for (const r of await db.select().from(appSettings).where(inArray(appSettings.key, [...REPORT_NAME_KEYS]))) {
    names[r.key as keyof ReportNames] = r.value;
  }
  return names;
}

export async function writeReportNames(db: Db, names: ReportNames, by: string): Promise<void> {
  await db.transaction(async (tx) => {
    for (const key of REPORT_NAME_KEYS) {
      await tx.insert(appSettings).values({ key, value: names[key], updatedBy: by })
        .onConflictDoUpdate({ target: appSettings.key, set: { value: names[key], updatedBy: by, updatedAt: new Date() } });
    }
  });
}

export async function insertReport(db: Db, report: { id: string; snapshot: ReportSnapshot; params: ReportParams; by: string }): Promise<void> {
  const s = report.snapshot;
  await db.insert(reports).values({ id: report.id, type: s.type, fund: s.fund, month: s.month, params: report.params, snapshot: s, generatedBy: report.by });
}

export async function listReports(db: Db, f: { type?: string; fund?: string; month?: string } = {}): Promise<SavedReportSummary[]> {
  const where = [f.type && eq(reports.type, f.type), f.fund && eq(reports.fund, f.fund), f.month && eq(reports.month, f.month)].filter((x) => !!x);
  const rows = await db.select(summaryColumns).from(reports).where(where.length ? and(...where) : undefined).orderBy(desc(reports.generatedAt)).limit(500);
  return rows.map((r) => ({ ...r, type: r.type as ReportType, status: r.status as ReportStatus }));
}

export async function findReport(db: Db, id: string): Promise<SavedReport | null> {
  const [r] = await db.select().from(reports).where(eq(reports.id, id)).limit(1);
  if (!r) return null;
  return {
    id: r.id, type: r.type as ReportType, fund: r.fund, month: r.month, status: r.status as ReportStatus, generatedBy: r.generatedBy,
    generatedAt: r.generatedAt, submittedBy: r.submittedBy, submittedAt: r.submittedAt,
    params: r.params as ReportParams, snapshot: r.snapshot as ReportSnapshot,
  };
}

/** Marks this copy as the one submitted; any earlier submitted copy of the same report and month is superseded. */
export async function markSubmitted(db: Db, report: SavedReportSummary, by: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.update(reports).set({ status: 'SUPERSEDED' })
      .where(and(eq(reports.type, report.type), eq(reports.fund, report.fund), eq(reports.month, report.month), eq(reports.status, 'SUBMITTED')));
    await tx.update(reports).set({ status: 'SUBMITTED', submittedBy: by, submittedAt: new Date() }).where(eq(reports.id, report.id));
  });
}
