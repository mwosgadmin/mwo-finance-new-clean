import 'server-only';
import { loadBooks } from '@/lib/db/books';
import { getDb } from '@/lib/db/client';
import {
  findReport, insertReport, listReports, markSubmitted, readReportNames, writeReportNames, type SavedReport, type SavedReportSummary,
} from '@/lib/db/reports';
import {
  buildReport, REPORT_TYPES, reportChecks, ReportRequestError, type ReportCheck, type ReportRequest, type ReportSnapshot, type ReportType,
} from '@/lib/engine';
import { REPORT_NAME_KEYS, withPreparer, type ReportNames } from '@/lib/reportNames';
import { getBooks } from './books';
import { requireAdmin, requireEditor, requireNonAuditor } from './session';

export class ReportError extends Error {}

type Raw = Record<string, unknown>;
const text = (raw: Raw, key: string) => (typeof raw[key] === 'string' ? (raw[key] as string).trim() : '');

/** type, fund, month, local, php — from the report form or a saved preview's hidden fields. */
export function parseReportRequest(raw: Raw): ReportRequest {
  const type = text(raw, 'type') as ReportType;
  if (!REPORT_TYPES.includes(type)) throw new ReportError('Choose the report.');
  const rate = (key: string) => {
    const v = text(raw, key).replace(/,/g, '');
    return v ? Number(v) : undefined;
  };
  return { type, fund: text(raw, 'fund'), month: text(raw, 'month'), localPerUsd: rate('local'), phpPerUsd: rate('php') };
}

function build(books: Parameters<typeof buildReport>[0], request: ReportRequest): ReportSnapshot {
  try {
    return buildReport(books, request);
  } catch (e) {
    if (e instanceof ReportRequestError) throw new ReportError(e.message);
    throw e;
  }
}

export async function getReportNames(): Promise<ReportNames> {
  await requireNonAuditor();
  return readReportNames(await getDb());
}

/** The report as the books stand now, not saved. */
export async function previewReport(raw: Raw): Promise<{ request: ReportRequest; snapshot: ReportSnapshot; checks: ReportCheck[]; names: ReportNames }> {
  await requireNonAuditor();
  const request = parseReportRequest(raw);
  const [books, saved] = await Promise.all([getBooks(), getReportNames()]);
  const snapshot = build(books, request);
  // 'by' is the Prepared by chosen when the report was asked for
  return { request, snapshot, checks: reportChecks(snapshot), names: withPreparer(saved, text(raw, 'by')) };
}

/** Any signed-in user can save a copy; it keeps the figures and names as they are now. */
export async function saveReport(raw: Raw): Promise<string> {
  const user = await requireEditor();
  const request = parseReportRequest(raw);
  const db = await getDb();
  const snapshot = build(await loadBooks(db), request);
  const id = crypto.randomUUID();
  await insertReport(db, {
    id, snapshot, by: user.email,
    params: {
      names: withPreparer(await readReportNames(db), text(raw, 'by')),
      ...(snapshot.type === 'SUMMARY' ? { localPerUsd: request.localPerUsd, phpPerUsd: request.phpPerUsd } : {}),
    },
  });
  return id;
}

export async function getSavedReports(filter: { type?: string; fund?: string; month?: string } = {}): Promise<SavedReportSummary[]> {
  await requireNonAuditor();
  return listReports(await getDb(), filter);
}

export async function getSavedReport(id: string): Promise<SavedReport | null> {
  await requireNonAuditor();
  return findReport(await getDb(), id);
}

/** Admins mark the copy that was submitted (the one liquidated). */
export async function submitReport(id: unknown): Promise<void> {
  const admin = await requireAdmin();
  const db = await getDb();
  const report = typeof id === 'string' ? await findReport(db, id) : null;
  if (!report) throw new ReportError('That report no longer exists.');
  if (report.status === 'SUBMITTED') throw new ReportError('This copy is already marked as submitted.');
  await markSubmitted(db, report, admin.email);
}

export async function updateReportNames(raw: Raw): Promise<void> {
  const admin = await requireAdmin();
  const names = Object.fromEntries(REPORT_NAME_KEYS.map((k) => [k, text(raw, k)])) as ReportNames;
  const long = REPORT_NAME_KEYS.find((k) => names[k].length > 120);
  if (long) throw new ReportError('Keep each name under 120 characters.');
  await writeReportNames(await getDb(), names, admin.email);
}
