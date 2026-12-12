/**
 * Database schema (Postgres). Money is stored as integer cents (bigint); dates as yyyy-mm-dd text, the liquidation
 * month as yyyy-mm text — the same shapes the engine works with (src/lib/engine/types.ts).
 * The Ledger is append-only: corrections are reversals or adjustments (rulebook §5), never edits.
 */
import { sql } from 'drizzle-orm';
import { bigint, boolean, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

const cents = (name: string) => bigint(name, { mode: 'number' });

/** Sub-accounts. `category` decides reports and page (engine FundCategory); SYSTEM ones come with the database. */
export const funds = pgTable('funds', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull().default(''),
  station: text('station').notNull().default(''),
  defaultAuthorityType: text('default_authority_type').notNull().default(''),
  homeAccount: text('home_account').notNull().default(''),
  active: boolean('active').notNull().default(true),
  sort: integer('sort').notNull().default(0),
});

/**
 * The post's bank accounts (Settings → Accounts) and the two cash pools. `kind` says what a bank account is for —
 * VF (VF Collection Fund) or REGULAR (Regular Fund) — and is CASH for COH-LOCAL and COH-USD, which every post has.
 */
export const bankAccounts = pgTable('bank_accounts', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  accountNo: text('account_no').notNull().default(''),
  currency: text('currency').notNull().default(''),
  kind: text('kind').notNull().default(''),
  sort: integer('sort').notNull().default(0),
});

export const uacs = pgTable('uacs', {
  id: text('id').primaryKey(),
  code: text('code').notNull().default(''),
  name: text('name').notNull(),
  cdregColumn: boolean('cdreg_column').notNull().default(false),
  active: boolean('active').notNull().default(true),
});

export const authorities = pgTable('authorities', {
  ref: text('ref').primaryKey(),
  type: text('type').notNull(),
  docNo: text('doc_no').notNull().default(''),
  dateIssued: text('date_issued').notNull().default(''),
  dateReceived: text('date_received').notNull().default(''),
  bankAccount: text('bank_account').notNull().default(''),
  purpose: text('purpose').notNull().default(''),
  authorizedCents: cents('authorized_cents').notNull().default(0),
  status: text('status').notNull().default('OPEN'),
  /**
   * ADA only (Labor Attaché, 13 Oct 2026). What the bank actually credited, which can be less than the amount
   * ordered: the remitting and receiving banks take their cut at source, so it never appears on the statement as a
   * charge. The shortfall is booked as a REMITTANCE_VARIANCE against `varianceFund` (usually MOOE).
   * Zero means not recorded. An ADL is a claim on money already in the VF pool, so neither applies.
   */
  remittedCents: cents('remitted_cents').notNull().default(0),
  varianceFund: text('variance_fund').notNull().default(''),
  /** USD → PHP at the rate the authority was issued at, for reporting home in pesos. Null when not recorded. */
  phpFx: doublePrecision('php_fx'),
});

export const authorityLines = pgTable('authority_lines', {
  id: text('id').primaryKey(),
  ref: text('ref').notNull(),
  fund: text('fund').notNull(),
  amountCents: cents('amount_cents').notNull(),
  appliesCy: integer('applies_cy').notNull(),
}, (t) => [index('authority_lines_ref_idx').on(t.ref)]);

export const ledgerEntries = pgTable('ledger_entries', {
  id: text('id').primaryKey(),
  date: text('date').notNull(),
  month: text('month').notNull(),
  type: text('type').notNull(),
  status: text('status').notNull().default('POSTED'),
  authorityRef: text('authority_ref').notNull().default(''),
  fromFund: text('from_fund').notNull().default(''),
  fromAccount: text('from_account').notNull().default(''),
  toFund: text('to_fund').notNull().default(''),
  toAccount: text('to_account').notNull().default(''),
  chargeFund: text('charge_fund').notNull().default(''),
  currency: text('currency').notNull(),
  amountCents: cents('amount_cents').notNull(),
  fxRate: doublePrecision('fx_rate'),
  usdCents: cents('usd_cents').notNull(),
  localCents: cents('local_cents'),
  orNo: text('or_no').notNull().default(''),
  payee: text('payee').notNull().default(''),
  particulars: text('particulars').notNull().default(''),
  ofwBeneficiary: text('ofw_beneficiary').notNull().default(''),
  uacsId: text('uacs_id').notNull().default(''),
  programId: text('program_id').notNull().default(''),
  docRef: text('doc_ref').notNull().default(''),
  stmtLineId: text('stmt_line_id').notNull().default(''),
  notes: text('notes').notNull().default(''),
  /** the entry this one reverses, for corrections */
  reversesId: text('reverses_id').notNull().default(''),
  createdBy: text('created_by').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  /** the Admin who posted a draft ('' for entries posted directly or imported) */
  approvedBy: text('approved_by').notNull().default(''),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  updatedBy: text('updated_by').notNull().default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }),
  /** staff member who paid it personally (sub-account trackers) */
  payor: text('payor').notNull().default(''),
  /** false while the payor is still owed */
  paid: boolean('paid').notNull().default(true),
  /** AKSYON Fund tracker classification and subclassification (the AF column in uacs_id follows from them) */
  classification: text('classification').notNull().default(''),
  subclassification: text('subclassification').notNull().default(''),
  /**
   * Whether the authority and FX rate on this row are the app's to maintain (Labor Attaché, 3 Nov 2026).
   * AUTO: they were derived from the cash on hand, so re-stamping a month may move them onto the lot that actually
   * funded the payment. PINNED: someone set the rate or the authority by hand, saying which cash this came from,
   * and re-stamping leaves it alone.
   */
  stamp: text('stamp').notNull().default('AUTO'),
}, (t) => [
  index('ledger_month_idx').on(t.month),
  index('ledger_date_idx').on(t.date),
  index('ledger_authority_idx').on(t.authorityRef),
  index('ledger_stmt_idx').on(t.stmtLineId),
]);

export const statementLines = pgTable('statement_lines', {
  id: text('id').primaryKey(),
  account: text('account').notNull(),
  date: text('date').notNull(),
  description: text('description').notNull().default(''),
  debitCents: cents('debit_cents').notNull().default(0),
  creditCents: cents('credit_cents').notNull().default(0),
  runningBalanceCents: cents('running_balance_cents'),
  isSplit: boolean('is_split').notNull().default(false),
  fund: text('fund').notNull().default(''),
  authorityRef: text('authority_ref').notNull().default(''),
  type: text('type').notNull().default(''),
  matchedLedgerIds: text('matched_ledger_ids').array().notNull().default(sql`'{}'::text[]`),
  createdBy: text('created_by').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('statement_account_date_idx').on(t.account, t.date)]);

/**
 * Every change to an entry or a statement line after it is created: who, when, why, and the row before and after.
 * Admins may edit posted entries (14 Sep 2026); this log is what keeps that auditable.
 */
export const auditLog = pgTable('audit_log', {
  id: text('id').primaryKey(),
  entity: text('entity').notNull(), // ENTRY | STATEMENT
  entityId: text('entity_id').notNull(),
  action: text('action').notNull(), // CREATE | EDIT | APPROVE | VOID
  by: text('by').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  reason: text('reason').notNull().default(''),
  before: jsonb('before'),
  after: jsonb('after'),
}, (t) => [index('audit_entity_idx').on(t.entity, t.entityId)]);

export const controlTotals = pgTable('control_totals', {
  fund: text('fund').notNull(),
  type: text('type').notNull(),
  cy: integer('cy').notNull(),
  expectedCents: cents('expected_cents').notNull(),
  source: text('source').notNull().default(''),
}, (t) => [primaryKey({ columns: [t.fund, t.type, t.cy] })]);

export const liquidations = pgTable('liquidations', {
  id: text('id').primaryKey(),
  ref: text('ref').notNull(),
  dateSubmitted: text('date_submitted').notNull().default(''),
  reportRef: text('report_ref').notNull().default(''),
  amountUsdCents: cents('amount_usd_cents').notNull(),
  status: text('status').notNull().default('SUBMITTED'),
});

/** WFP programs (ref_Programs). */
export const programs = pgTable('programs', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  active: boolean('active').notNull().default(true),
});

/** People who may pay office expenses out of pocket (the payor list on the trackers). Set by an Admin. */
export const payors = pgTable('payors', {
  name: text('name').primaryKey(),
  sort: integer('sort').notNull().default(0),
  active: boolean('active').notNull().default(true),
});

/**
 * The local hires and what each is due a month (Labor Attaché, 3 Dec 2026): the office's payslip sheet, kept here
 * so the Local Hire pages can show what the year should have cost. Names and salaries are office data — they live
 * in the database, entered by an Admin, never in the repository.
 */
export const localHires = pgTable('local_hires', {
  name: text('name').primaryKey(),
  /** the local hire sub-account that pays them (category LOCAL_HIRE) */
  fund: text('fund').notNull(),
  active: boolean('active').notNull().default(true),
  housingCents: cents('housing_cents').notNull().default(0),
  medicalCents: cents('medical_cents').notNull().default(0),
  basicCents: cents('basic_cents').notNull().default(0),
  /** yyyy-mm of the last month they were due a fee; '' while they are still here or when it is not known */
  leftMonth: text('left_month').notNull().default(''),
  sort: integer('sort').notNull().default(0),
});

/** Who may sign in (Google accounts on the approved list) and their app role — not the report signatories. */
export const appUsers = pgTable('app_users', {
  email: text('email').primaryKey(),
  name: text('name').notNull().default(''),
  role: text('role').notNull().default('STAFF'), // ADMIN | STAFF
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Every report saved from the app, with the figures as they were when it was generated (the snapshot), so a later
 * correction in the Ledger never changes a report that was already submitted. One SUBMITTED copy per report and
 * month; an older submitted copy becomes SUPERSEDED.
 */
export const reports = pgTable('reports', {
  id: text('id').primaryKey(),
  type: text('type').notNull(), // CDREC | CDREG | SUMMARY | BANKREC
  fund: text('fund').notNull().default(''),
  month: text('month').notNull(),
  status: text('status').notNull().default('SAVED'), // SAVED | SUBMITTED | SUPERSEDED
  params: jsonb('params').notNull(), // rates and the names printed on it
  snapshot: jsonb('snapshot').notNull(),
  generatedBy: text('generated_by').notNull(),
  generatedAt: timestamp('generated_at', { withTimezone: true }).notNull().defaultNow(),
  submittedBy: text('submitted_by').notNull().default(''),
  submittedAt: timestamp('submitted_at', { withTimezone: true }),
}, (t) => [index('reports_period_idx').on(t.type, t.fund, t.month)]);

/**
 * The post's settings, as keys and values, set by an Admin: the post (name, local currency, time zone, first year of
 * the books — Settings → Post & currency) and the names printed on reports (entity, accountable officer, prepared
 * by, certified correct — Reports → Names).
 */
export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull().default(''),
  updatedBy: text('updated_by').notNull().default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Overview cards a user has hidden — per user; the Accounts page still lists everything. */
export const hiddenCards = pgTable('hidden_cards', {
  email: text('email').notNull(),
  fund: text('fund').notNull(),
  source: text('source').notNull(), // REGULAR | VF
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.email, t.fund, t.source] })]);

/**
 * Liquidation months an Admin has locked (Labor Attaché, 12 Oct 2026). A locked month is one already reported: a
 * transaction may still be *dated* in it, but it can no longer be *liquidated* in it — it goes to the next open
 * month instead. A row with status OPEN is a month that was locked and then reopened; the history stays visible.
 */
export const liquidationMonths = pgTable('liquidation_months', {
  month: text('month').primaryKey(), // yyyy-mm
  status: text('status').notNull().default('LOCKED'), // LOCKED | OPEN
  lockedAt: timestamp('locked_at', { withTimezone: true }),
  lockedBy: text('locked_by').notNull().default(''),
  reason: text('reason').notNull().default(''),
});

export const fiscalYears = pgTable('fiscal_years', {
  year: integer('year').primaryKey(),
  status: text('status').notNull().default('OPEN'), // OPEN | CLOSED
  closedAt: timestamp('closed_at', { withTimezone: true }),
  closedBy: text('closed_by').notNull().default(''),
});
