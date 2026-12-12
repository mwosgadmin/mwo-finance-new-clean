-- The defaults a new post starts from. No ADAs, ADLs, transactions or statement lines: the post sets those up.
-- Everything here can be renamed in Settings; the bank accounts and the five sub-accounts can also be deleted.

-- Cash on hand: every post holds cash in its local currency and in USD (their ids are fixed).
-- Bank accounts: the VF Collection Fund and the MOOE / Regular Fund account. Add the account numbers in Settings → Accounts.
INSERT INTO "bank_accounts" ("id", "name", "account_no", "currency", "kind", "sort") VALUES
	('VF-BANK', 'VF Collection Fund', '', 'USD', 'VF', 1),
	('MOOE-BANK', 'MOOE (Regular Fund)', '', 'USD', 'REGULAR', 2),
	('COH-LOCAL', 'Cash on hand — local currency', '', '', 'CASH', 90),
	('COH-USD', 'Cash on hand — USD', '', 'USD', 'CASH', 91)
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint

-- Built-in sub-accounts the books rely on (category SYSTEM), then the five every post starts with.
INSERT INTO "funds" ("id", "name", "category", "station", "default_authority_type", "home_account", "active", "sort") VALUES
	('VF-POOL', 'VF Collections — uncommitted', 'SYSTEM', '', '', 'VF-BANK', true, 1),
	('MAINT', 'Maintaining balance', 'SYSTEM', '', '', 'MOOE-BANK', true, 2),
	('INT-ADJ', 'Adjustment / Interest', 'SYSTEM', '', '', '', true, 3),
	('MOOE', 'MOOE', 'MOOE', '', 'ADA', 'MOOE-BANK', true, 10),
	('AF', 'AKSYON Fund', 'AF', '', 'ADA', 'MOOE-BANK', true, 20),
	('MWRC', 'MWRC (Shelter) Rental', 'OTHER', '', 'ADL', 'VF-BANK', true, 30),
	('LH-ATN', 'Local Hire — ATN', 'LOCAL_HIRE', '', 'ADA', 'MOOE-BANK', true, 40),
	('LH-REG', 'Local Hire — Regular', 'LOCAL_HIRE', '', 'ADL', 'VF-BANK', true, 50)
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint

-- Categories: the ten UACS object codes with their own column on the LR-MOOE-CDReg (rulebook §8.2), and the
-- AKSYON Fund columns. Add the post's other UACS codes in Settings → Categories & programs.
INSERT INTO "uacs" ("id", "code", "name", "cdreg_column", "active") VALUES
	('UACS-001', '5020101000', 'Traveling Expenses - Local', true, true),
	('UACS-002', '5020102000', 'Traveling Expenses - Foreign', true, true),
	('UACS-003', '5020301002', 'Office Supplies Expenses - Regular', true, true),
	('UACS-004', '5020309000', 'Fuel, Oil and Lubricants Expenses', true, true),
	('UACS-005', '5020399000', 'Other Supplies and Materials Expenses', true, true),
	('UACS-006', '5020499000', 'Electricity Expenses', true, true),
	('UACS-007', '5020501000', 'Postage and Courier Services', true, true),
	('UACS-008', '5029903000', 'Representation Expenses', true, true),
	('UACS-009', '5030104000', 'Bank Transaction Fee', true, true),
	('UACS-010', '5029999000', 'Other Maintenance and Operating Expenses', true, true),
	('AF-01', '', 'Financial Assistance - Medical', true, true),
	('AF-02', '', 'Financial Assistance - Quick AF', true, true),
	('AF-03', '', 'Medical Assistance', true, true),
	('AF-04', '', 'Legal Assistance', true, true),
	('AF-05', '', 'Repatriation', true, true),
	('AF-06', '', 'Operating Expenses', true, true),
	('AF-07', '', 'Accommodation', true, true),
	('AF-08', '', 'Others', false, true)
ON CONFLICT ("id") DO NOTHING;
