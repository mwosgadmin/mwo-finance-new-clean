# MWO Finance — app requirements (Vercel)

From the Labor Attaché, 14 Sep 2026; made post-neutral for any MWO post (each post sets up its own accounts,
sub-accounts, currency and time zone). The accounting rules are in `accounting-rules.md`; this file is what the app
must show and let people do. "Engine" refers to `src/lib/engine` (pure TypeScript, money in cents).

## 0. Login page
* Sign in before anything else. Proposed: Google sign-in limited to approved email addresses (see 5. Users / Access).

## 1. Overview (dashboard)
Cards and trends, plus everything the prototype's Dashboard shows today.

**Groups of cards**
* **MOOE** — split by source: **ADA** (Regular Fund) and **ADL** (VF Collection Fund).
* **AKSYON Fund** — the post's AKSYON Fund sub-accounts.
* **Other sub-accounts** — Local Hire (Regular, ATN), MWRC rent, and any other sub-account the post sets up.

**Every card shows**
* All-in balance (bank + cash on hand + in transit)
* Amount not yet withdrawn
* Amount available for utilization
* Overdrawn amount (only when there is one)
* Total authority / advance
* A **Regular Fund** or **VF Collection Fund** tag — by colour and/or grouping (use the official names on screen)
* Click → the account page for that sub-account

**Also on the overview:** trends over time (month-end balances, spending by month), bank balances, VF free to commit,
exceptions (the rulebook checks: bank tie, control totals, overdraws, negative cash, conduits, untagged lines).

Engine: `subAccountBalances`, `authorityStatus`, `adlUndrawnByFund`, `freeToCommit`, `runChecks`,
`accountBalance` per month-end (trends).

## 2. Account page
* View **per fund source** (Regular Fund / VF Collection Fund) or **per sub-account** (option on the page).
* The list of accounts adds **Utilized** (spent under the card's authorities: payments from cash or bank, less
  refunds — the ledger, not liquidation reports) and **% utilized** (utilized ÷ total authority).
* Balances as on the card, the authorities (ADA/ADL) behind it with their status (in scope, withdrawn, spent,
  unwithdrawn, cash on hand, liquidated), cash lots by withdrawal and rate, month-by-month movement, and the ledger
  lines for it.

Engine: `subAccountBalances`, `authorityStatus`, `reportData` (lots), `bankRecMatrix` (fund-source view).

## 3. Ledgers — transactions
* The transaction list (search, filter by account / sub-account / authority / month / type / status), open a
  transaction, add and correct entries.
* Staff enter drafts; an Admin approves them to post (decision 6). Admins can edit or void entries, with a reason for a
  posted one; the history of every change is kept (decision 7).
* Bank statements and their matching belong here too (statement lines, split lines, links). Lines are added by hand
  from the bank's statement for now (decision 8).

## 4. Reports
* **Previous reports** — every report generated, kept with its period, who generated it and when (the submitted
  version is what was liquidated).
* **Report generation** — per sub-account and liquidation month: CDRec, CDReg (MOOE / AF templates, never mixed),
  Summary of Cash Disbursements; bank reconciliation per bank account (the VF single-month format when the actual
  collections are available).
* **Save as PDF** (and keep the XLSX in the office template layout).
* **Annual report** — the year's totals per sub-account and authority (layout to be confirmed).

Engine: `reportData`, `cashDisbursementsRegister`, `summaryOfCashDisbursements`, `bankRecMatrix`.

## 5. Settings
* **Post & currency** — the post's name, local currency, time zone and first year of the books.
* **Users** — who can sign in.
* **Access** — what each user can do (proposed roles: Labor Attaché / approver, finance staff / preparer, viewer).
* **Accounts** — add, edit or delete the post's bank accounts (Regular Fund, VF Collection Fund). Default: two, VF and MOOE.
* **Edit ADA / ADL** (authorities and their lines by sub-account and year).
* **Sub-accounts** — add, edit or delete. Default: MOOE, AF, MWRC, LH-ATN, LH-REG.
* **Categories & programs** — UACS object codes, AF columns, WFP programs.
* **Save data** — export / backup of the books.
* **Reset** — restore from a backup (restricted to the Labor Attaché; confirmation required).

## Decisions (Labor Attaché, 14 Sep 2026)
1. **Login:** Google accounts limited to an approved list. The list will be provided later.
2. **Roles:** two app roles — **Admin** and **Staff**. These are access roles only; they are **not** the report
   signatories (prepared by / certified correct), which stay report-level settings (§8 of the rulebook).
   Proposed split until told otherwise: Admin = everything including Settings (users, access, accounts, authorities,
   sub-accounts, save data, reset); Staff = overview, account pages, ledgers (enter and correct transactions), reports.
3. **Amount available for utilization** = cash on hand + amount not yet withdrawn, never below zero.
4. **Annual report:** layout to be provided later — deferred.
5. **Reset** is replaced by **Close year** (confirmed 14 Sep 2026 — the office closes the books each year; clearing
   is not needed). It always offers to **save data / back up first**. Nothing is deleted:
   * **Close year** (Admin): back up first; lock the year's entries (read-only — corrections after closing go in as
     dated adjustments); compute every sub-account's closing position (bank, cash by withdrawal lot and rate, in
     transit) and post it as the new year's opening balances; carry each authority's unspent part forward as a
     next-year line (the same way the 2025 ADAs were carried into 2026), and close fully used authorities.
   * The closed year stays viewable — previous reports, the annual report, audits (COA) and bank reconciliations all
     need it.
   * A true **clear everything** stays available only as an Admin tool for a test copy, never for the live books.
6. **Posting** (14 Sep 2026): Admin gives final approval. Staff entries are drafts until an Admin approves them;
   drafts do not count in balances, checks or reports.
7. **Corrections** (14 Sep 2026): Admins can edit an entry. A posted entry needs a reason; the audit log keeps who,
   when, why and the figures before and after. Void instead of delete.
8. **Bank statements** (14 Sep 2026): the office has the bank's PDFs; for now statement lines are added manually.
9. **Sub-account trackers** (15 Sep 2026) — a page per sub-account like the office's MOOE sheet, on the Ledger:
   * Cards: cash on hand (local currency, USD), not yet withdrawn / Regular Fund, this month's expenses, payables
     per payor (lines with a payor and Paid unticked).
   * Add new entry: date, OR no., payee (previous payees suggested, or a new one), category (UACS), particulars, WFP
     program, debit or credit, currency (local by default), payor, Paid. A credit is an EXPENSE from local or USD cash,
     at the rate of the oldest local cash still held (FIFO by the authority's date received, changeable); a debit is a
     WITHDRAWAL under the sub-account's usual authority (ADL from the VF Collection Fund, ADA from the Regular Fund)
     with the rate obtained. Staff lines are drafts until an Admin approves. An unpaid line still reduces cash on hand (as in the
     sheet); the payables card shows what is owed.
   * The payor list is kept in the app (Admin edits it in Settings → Payors), not in the code.
   * Spending overview (toggle): spent and % by WFP program and by category, for a month and year to date.
   * Disbursement Voucher (COA Appendix 32) for any payment, printed or saved as PDF; DV No., mode of payment, fund
     cluster, TIN and address are typed on the voucher page and not saved.
