CREATE TABLE "app_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text DEFAULT '' NOT NULL,
	"updated_by" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_users" (
	"email" text PRIMARY KEY NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"role" text DEFAULT 'STAFF' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" text PRIMARY KEY NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text NOT NULL,
	"action" text NOT NULL,
	"by" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"before" jsonb,
	"after" jsonb
);
--> statement-breakpoint
CREATE TABLE "authorities" (
	"ref" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"doc_no" text DEFAULT '' NOT NULL,
	"date_issued" text DEFAULT '' NOT NULL,
	"date_received" text DEFAULT '' NOT NULL,
	"bank_account" text DEFAULT '' NOT NULL,
	"purpose" text DEFAULT '' NOT NULL,
	"authorized_cents" bigint DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"remitted_cents" bigint DEFAULT 0 NOT NULL,
	"variance_fund" text DEFAULT '' NOT NULL,
	"php_fx" double precision
);
--> statement-breakpoint
CREATE TABLE "authority_lines" (
	"id" text PRIMARY KEY NOT NULL,
	"ref" text NOT NULL,
	"fund" text NOT NULL,
	"amount_cents" bigint NOT NULL,
	"applies_cy" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bank_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"account_no" text DEFAULT '' NOT NULL,
	"currency" text DEFAULT '' NOT NULL,
	"kind" text DEFAULT '' NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "control_totals" (
	"fund" text NOT NULL,
	"type" text NOT NULL,
	"cy" integer NOT NULL,
	"expected_cents" bigint NOT NULL,
	"source" text DEFAULT '' NOT NULL,
	CONSTRAINT "control_totals_fund_type_cy_pk" PRIMARY KEY("fund","type","cy")
);
--> statement-breakpoint
CREATE TABLE "fiscal_years" (
	"year" integer PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"closed_at" timestamp with time zone,
	"closed_by" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "funds" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category" text DEFAULT '' NOT NULL,
	"station" text DEFAULT '' NOT NULL,
	"default_authority_type" text DEFAULT '' NOT NULL,
	"home_account" text DEFAULT '' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hidden_cards" (
	"email" text NOT NULL,
	"fund" text NOT NULL,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hidden_cards_email_fund_source_pk" PRIMARY KEY("email","fund","source")
);
--> statement-breakpoint
CREATE TABLE "ledger_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"date" text NOT NULL,
	"month" text NOT NULL,
	"type" text NOT NULL,
	"status" text DEFAULT 'POSTED' NOT NULL,
	"authority_ref" text DEFAULT '' NOT NULL,
	"from_fund" text DEFAULT '' NOT NULL,
	"from_account" text DEFAULT '' NOT NULL,
	"to_fund" text DEFAULT '' NOT NULL,
	"to_account" text DEFAULT '' NOT NULL,
	"charge_fund" text DEFAULT '' NOT NULL,
	"currency" text NOT NULL,
	"amount_cents" bigint NOT NULL,
	"fx_rate" double precision,
	"usd_cents" bigint NOT NULL,
	"local_cents" bigint,
	"or_no" text DEFAULT '' NOT NULL,
	"payee" text DEFAULT '' NOT NULL,
	"particulars" text DEFAULT '' NOT NULL,
	"ofw_beneficiary" text DEFAULT '' NOT NULL,
	"uacs_id" text DEFAULT '' NOT NULL,
	"program_id" text DEFAULT '' NOT NULL,
	"doc_ref" text DEFAULT '' NOT NULL,
	"stmt_line_id" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"reverses_id" text DEFAULT '' NOT NULL,
	"created_by" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approved_by" text DEFAULT '' NOT NULL,
	"approved_at" timestamp with time zone,
	"updated_by" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone,
	"payor" text DEFAULT '' NOT NULL,
	"paid" boolean DEFAULT true NOT NULL,
	"classification" text DEFAULT '' NOT NULL,
	"subclassification" text DEFAULT '' NOT NULL,
	"stamp" text DEFAULT 'AUTO' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "liquidation_months" (
	"month" text PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'LOCKED' NOT NULL,
	"locked_at" timestamp with time zone,
	"locked_by" text DEFAULT '' NOT NULL,
	"reason" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "liquidations" (
	"id" text PRIMARY KEY NOT NULL,
	"ref" text NOT NULL,
	"date_submitted" text DEFAULT '' NOT NULL,
	"report_ref" text DEFAULT '' NOT NULL,
	"amount_usd_cents" bigint NOT NULL,
	"status" text DEFAULT 'SUBMITTED' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "local_hires" (
	"name" text PRIMARY KEY NOT NULL,
	"fund" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"housing_cents" bigint DEFAULT 0 NOT NULL,
	"medical_cents" bigint DEFAULT 0 NOT NULL,
	"basic_cents" bigint DEFAULT 0 NOT NULL,
	"left_month" text DEFAULT '' NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payors" (
	"name" text PRIMARY KEY NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "programs" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"fund" text DEFAULT '' NOT NULL,
	"month" text NOT NULL,
	"status" text DEFAULT 'SAVED' NOT NULL,
	"params" jsonb NOT NULL,
	"snapshot" jsonb NOT NULL,
	"generated_by" text NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"submitted_by" text DEFAULT '' NOT NULL,
	"submitted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "statement_lines" (
	"id" text PRIMARY KEY NOT NULL,
	"account" text NOT NULL,
	"date" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"debit_cents" bigint DEFAULT 0 NOT NULL,
	"credit_cents" bigint DEFAULT 0 NOT NULL,
	"running_balance_cents" bigint,
	"is_split" boolean DEFAULT false NOT NULL,
	"fund" text DEFAULT '' NOT NULL,
	"authority_ref" text DEFAULT '' NOT NULL,
	"type" text DEFAULT '' NOT NULL,
	"matched_ledger_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_by" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "uacs" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text DEFAULT '' NOT NULL,
	"name" text NOT NULL,
	"cdreg_column" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE INDEX "audit_entity_idx" ON "audit_log" USING btree ("entity","entity_id");--> statement-breakpoint
CREATE INDEX "authority_lines_ref_idx" ON "authority_lines" USING btree ("ref");--> statement-breakpoint
CREATE INDEX "ledger_month_idx" ON "ledger_entries" USING btree ("month");--> statement-breakpoint
CREATE INDEX "ledger_date_idx" ON "ledger_entries" USING btree ("date");--> statement-breakpoint
CREATE INDEX "ledger_authority_idx" ON "ledger_entries" USING btree ("authority_ref");--> statement-breakpoint
CREATE INDEX "ledger_stmt_idx" ON "ledger_entries" USING btree ("stmt_line_id");--> statement-breakpoint
CREATE INDEX "reports_period_idx" ON "reports" USING btree ("type","fund","month");--> statement-breakpoint
CREATE INDEX "statement_account_date_idx" ON "statement_lines" USING btree ("account","date");