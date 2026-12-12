# MWO Finance — Accounting Rules (the rulebook)

The specification the app follows, for any Migrant Workers Office post. **Check numbers against these rules, never
against whatever the code happens to do.** When a rule and the data disagree, report it; do not "fix" the rule.

What differs from post to post is set up in the app, not in these rules: the post's name, local currency and time
zone (Settings → Post & currency), its bank accounts (Settings → Accounts), its sub-accounts (Settings →
Sub-accounts), its ADAs / ADLs, and its opening balances.

---

## 1. Money and currencies

* The books are kept in **USD**, the currency of every ADA and ADL.
* Cash is held in USD and in the post's **local currency** (SGD, MYR, HKD …, set in Settings → Post & currency).
  Inside the app local-currency amounts are stored as `LOCAL`; the currency code is only a label, so correcting it
  relabels amounts without changing them.
* FX rates are quoted as **local currency per 1 USD**, four decimals on reports (1.2780).
* Money is held as integer cents. Conversions round half away from zero, once per line.

## 2. The two kinds of bank account (official names)

Every post keeps its money in two kinds of bank account. **For official purposes (reports, correspondence, COA) they
are the Regular Fund and the VF Collection Fund.** A post can have more than one account of a kind.

**Regular Fund** (through LDDAP-ADA / ORS): MOOE, AKSYON Fund, LH ATN, Capital Outlay, Other Special Funds.
ADAs are remitted into it.

**VF Collection Fund** (Verification Fee account): VF collections (credit only); MOOE, Capital Outlay and Other
Special Authorization through ADL only; ADL remittances.

**No withdrawal from the VF Collection Fund without authority.** Every debit must carry its ADL or other special
authorization; a debit without one is an exception to report (check C19), never something to absorb into VF-POOL.

### 2a. Accounts in the app

| Account | What | Notes |
|---|---|---|
| The post's bank accounts | Set up in Settings → Accounts, each marked *Regular Fund* or *VF Collection Fund* | Two to start with: `VF-BANK` (VF Collection Fund) and `MOOE-BANK` (Regular Fund). Add, rename or delete (only while unused). |
| `COH-LOCAL` | Cash on hand, local currency | Every row carries the local-currency → USD rate of the withdrawal it came from. Built in. |
| `COH-USD` | Cash on hand, USD | Built in. |
| `EXTERNAL` | Outside the books | Counter-account for expenses and receipts. Never carries a balance. |

## 3. Sub-accounts (funds)

Each sub-account holds its own money and is reported on its own. Its **category** decides its reports and its page:

| Category | Reports | Page |
|---|---|---|
| MOOE | MOOE-CDRec + LR-MOOE-CDReg | spending by WFP program and UACS category |
| AKSYON Fund (AF) | AF-CDRec + LR-AF-CDReg | spending by classification / subclassification |
| Local hire | CDRec only (MOOE-CDRec layout) | the staff list and what the year should have cost |
| Other | CDRec only (MOOE-CDRec layout) | like MOOE |

A new post starts with **MOOE, AF, MWRC, LH-ATN, LH-REG** (add, edit or delete them in Settings → Sub-accounts), and
three built-in ones the books rely on:

| fund_id | What |
|---|---|
| VF-POOL | VF collections not yet committed. ADL commitments are claims on it. |
| MAINT | The bank's maintaining balance. Never liquidated. |
| INT-ADJ | Bank interest and adjustments. |

A sub-account's **usual authority** (ADA or ADL) decides where its page withdraws cash from: under an ADL from VF-POOL
in the VF Collection Fund, under an ADA from the sub-account's own money in the Regular Fund.

## 4. Authorities (ADA / ADL) — the unit of accountability

* **ADA** (Authority to Debit Account): remitted by Home Office into the Regular Fund, then withdrawn or paid.
* **ADL**: a claim on the VF pool, drawn directly from the VF Collection Fund to cash (or paid from it).
* Each authority has lines (sub-account, amount in USD, the year it applies to). **In scope = lines for the first
  year of the books or later** (Settings → Post & currency). Anything drawn or spent before is in the opening balances.
* ADAs and ADLs are *advances* the Accountable Officer must support. **Liquidated** = amounts in liquidation reports
  actually submitted (VOID ignored). **Spent** = expenses in the Ledger. They are different things.
* **A fully withdrawn ADL is closed**: an OPEN ADL with in scope > 0 and unwithdrawn = 0 is treated as CLOSED —
  nothing more can be drawn. Cash already drawn stays on hand until spent. An overdrawn ADL (unwithdrawn < 0) stays
  OPEN so C6 keeps flagging it. Derived, not stored: a refund or a new line reopens it. ADAs are not affected.

### The identity (per authority) — must hold to the cent
```
in_scope = unwithdrawn + cash_on_hand + spent + returned
withdrawn   = WITHDRAWAL rows + OPENING_BALANCE cash rows carrying this authority (prior-year money held on 1 Jan)
paid_bank   = EXPENSE / BANK_CHARGE / REMITTANCE_VARIANCE from a bank account, less REFUNDs into it
paid_cash   = the same from cash on hand, less REFUNDs into it
spent       = paid_bank + paid_cash
returned    = RETURN_TO_VF
unwithdrawn = in_scope − withdrawn − paid_bank − returned
cash_on_hand= withdrawn − paid_cash
unliquidated= authorized (full face) − liquidated − returned
```
USD amounts: USD rows as is; local-currency rows = amount ÷ fx_rate (rate is local currency per USD).

## 5. The Ledger movement model

Every row moves a POSITIVE amount FROM (fund @ account) TO (counter fund @ counter account). Only `POSTED` counts
(DRAFT and VOID are ignored everywhere).

| txn_type | Moves | Notes |
|---|---|---|
| COLLECTION | EXTERNAL → VF Collection Fund (VF-POOL) | verification fees and other collections |
| REMITTANCE | EXTERNAL → Regular Fund | an ADA at its DECLARED amount |
| REMITTANCE_VARIANCE | bank → EXTERNAL | declared less received (fee netted at source); charged to the sub-account named on the ADA (usually MOOE), no authority |
| WITHDRAWAL | bank → cash | FX rate stamped here (the rate actually obtained) |
| EXPENSE | cash or bank → EXTERNAL | needs UACS (or AF column) and OR no. where one exists |
| BANK_CHARGE | bank → EXTERNAL | UACS 5030104000; Regular Fund charges usually absorbed by MOOE with no authority |
| INTEREST | EXTERNAL → bank | books to INT-ADJ |
| REFUND | EXTERNAL → cash or bank | reduces spent of its authority |
| RETURN_TO_VF | cash or bank → VF Collection Fund | unused authority returned |
| FX_CONVERSION | COH-LOCAL ↔ COH-USD | same fund |
| FUND_TRANSFER | fund → fund | the only legal way to mix ADA and ADL money |
| ADJUSTMENT | any | a correcting movement; say why in the notes |
| OPENING_BALANCE | EXTERNAL → fund @ account | positions on 1 January of the first year; may carry the prior-year authority the cash came from |

**Entering and correcting.** Staff enter entries as DRAFT; an Admin approves them into POSTED, or posts directly.
Admins may **edit** or **void** an entry — a posted one only with a reason. Nothing is deleted: every create, edit,
approval and void is kept in the audit log with who, when, why and the row before and after. Statement lines are typed
in from the bank statement. A closed year cannot be changed; corrections then go in as a dated ADJUSTMENT.

`month` = the **liquidation month** (the month the expense is reported in), which can differ from the transaction
date. A month an Admin has locked has been reported: a transaction can still be *dated* in it but is *reported* in the
next open month. "Today" — the date a new entry starts with and the month it is reported in — is taken in the post's
time zone (Settings → Post & currency), never the server's.

## 6. FIFO on ADAs and ADLs — cash lots (the most important rule)

* A withdrawal into cash creates a **lot**: authority + rate. Local-currency spending is taken from lots oldest
  first and converted to USD at *that lot's* rate.
* **"Oldest" is decided by the authority, not by the cash:** authorities are used first in, first out by their
  **date received**. A withdrawal draws on the oldest authority that still has undrawn money and is split across two
  when that one runs out; cash is then spent from the oldest authority's lots first, and only within one authority by
  the date the cash arrived. An authority with no date goes last.
* A payment larger than the oldest lot **spills into the next**: one receipt becomes one row per lot, each carrying
  its own authority and rate, sharing one receipt reference; reports print them as the single receipt they are. The
  split is shown for confirmation before anything is saved.
* Re-arranging lots never moves the local or USD cash balance — the amounts paid are what they are — only which
  authority and rate a row is charged to, and so the USD value the reports print for local-currency rows.
* A USD payment made out of local cash converts at the lot rate. FX_CONVERSION rows move a lot between pools.
* Spending with no cash left is **pre-financed**: it is charged to the next withdrawal that funds it (and shows as a
  negative lot until then). This is real, not an error. Such a row is flagged *No authority* (C9) until the
  withdrawal is recorded, and **re-stamping** the month then moves it onto the lot that funded it. Rows whose rate or
  authority was set by hand are pinned and never re-stamped; locked months are never re-stamped.
* `FX-PROVISIONAL` in notes = a stand-in rate was used because the actual rate is not known yet. Flag these.

## 7. Standing rules

1. **Remittance shortfalls and bank charges on the Regular Fund** are absorbed by the sub-account named on the ADA
   (usually MOOE) **with no authority attached**, so the ADA stays whole at face value.
2. **Overdraw rule:** when a sub-account draws or spends more than one authority holds, the excess is charged to the
   next authority for the same purpose (FIFO by date received), splitting lines.
3. **Prior-year money spent this year** belongs to the authority it was drawn under, which gets a line for this year
   and is reopened.
4. The **disbursing officer** is set per report (the PREPARED BY line), not per transaction.
5. Do not invent amounts.

## 8. Monthly reports

A report covers one sub-account and one **liquidation month**. Templates are never mixed: **AF sub-accounts use only
the AF templates, MOOE sub-accounts only the MOOE templates**; every other sub-account reports on a CDRec only
(MOOE-CDRec layout). Every report prints the local currency's code as it was when the report was made.

### 8.1 CDRec (Cash Disbursements Record)
Columns: DATE · **DV No. / OR No.** (the Ledger reference, which is the DV number, then the OR number) · PAYEE ·
Category · UACS Code · DETAILS/PARTICULARS · ADVANCES USD · WITHDRAWALS (local) · [AF only: WITHDRAWALS USD] ·
PAYMENT DETAILS CR (local) / CR (USD) · Cash on Hand (local) · [AF: Cash on Hand USD] · Balance USD.
* "Total forwarded balance" = cash on hand at the start of the month.
* Every cash movement of the month in date order, running balances (local: prev + in − paid; USD likewise).
* "PAID DIRECT FROM THE BANK" — bank payments and charges of the sub-account, CR (USD); they do not move cash.
* **SUMMARY**: cash on hand by lot (authority and rate): Start · + Received · − Spent/out · End · Rate · End (USD);
  the bank part (USD); `start (USD) + money in from outside − money out = end`, and **Difference = 0.00**.
* Local cash left with a cent or less (rounding residue) is taken out **in the summary**, not as a transaction.
* A summary difference of USD 0.10 or less (each local line rounded on its own) is shown as an "FX rounding" line.
* The authorities behind the sub-account: utilized, cash on hand, and what is still undrawn in the bank.

### 8.2 CDReg (Cash Disbursements Register)
Date · DV No. = **the Ledger reference, never the ADL/ADA** · Payee · Particulars · Cash Advance (19901010) · Payments ·
[MOOE: UACS code; AF: Payments in USD] · Balance · breakdown columns · OTHERS.
* MOOE breakdown: 5020101000 Traveling–Local · 5020102000 Traveling–Foreign · 5020301002 Office Supplies ·
  5020309000 Fuel, Oil and Lubricants · 5020399000 Other Supplies and Materials · 5020499000 Electricity ·
  5020501000 Postage and Courier · 5029903000 Representation · 5030104000 Bank Transaction Fee · 5029999000 Other MOOE.
  Anything else → OTHERS with description and UACS code.
* AF breakdown: AF-01 FA–Medical · AF-02 FA–Quick AF · AF-03 Medical Assistance · AF-04 Legal Assistance ·
  AF-05 Repatriation · AF-06 Operating Expenses · AF-07 Accommodation. AF-08 (Others) and anything else → OTHERS.
* Local-currency section first, then the USD section (USD cash, then payments direct from the bank).
* Check on every totals row: **sum of breakdown columns + OTHERS = total payments**.

### 8.3 Summary of Cash Disbursements
Per sub-account and liquidation month: totals per line, TOTAL (local), USD equivalent and PHP total, at the rates
printed on the form (local per USD and PHP per USD, entered when the report is made). MOOE sub-accounts by UACS object
code only; AKSYON Fund sub-accounts by AF column only. Its totals equal the CDReg totals and the CDRec payments.

## 9. Bank reconciliation

The office's running grid for one bank account, 1 January to the month: one row per sub-account (maintaining balance
first, then MOOE, AKSYON Fund, local hire and the others, adjustment / interest last), opening then Deposit /
Withdrawal per month; Starting Balance, Subtotal, Ending Balance; the statement's month-end balance and
**Difference = 0.00**. The COA single-month VF Collection Fund reconciliation (book = last month's adjusted balance +
the month's actual collections from the office's own receipts) waits for the collections source.

## 10. The math checks (shown on the Overview)

| # | Check | Rule |
|---|---|---|
| C1 | Bank tie | Ledger balance of each bank account at every statement month-end = the statement's running balance |
| C2 | Sub-accounts sum | every movement in or out of a bank or cash names its sub-account |
| C3 | Cross-ties | per sub-account: Σ authority cash on hand = cash held; Σ open ADA unwithdrawn = its Regular Fund balance |
| C4 | Control totals | Σ in-scope authority lines per fund / type / year = the control totals |
| C5 | Statement coverage | every statement line posted to the Ledger to the cent; links point to real rows |
| C6 | Overdraw | no authority drawn or spent beyond its in-scope amount; no negative cash |
| C9 | Waiting for an authority | payments recorded ahead of the cash that funds them (information) |
| C19 | VF authority | every debit of the VF Collection Fund carries its ADL / special authorization |
| C20 | VF source | a VF withdrawal is drawn on VF-POOL, not on a sub-account |

Report checks: CDRec summary difference 0.00 (±0.01); CDReg breakdown + OTHERS = payments; Summary = CDReg = CDRec.

## 11. How to do the math

* Compute with code, never in your head. Work in integer cents; convert local → USD per line (`round(local / rate, 2)`).
* Tolerance: 0.00 for anything that is not FX-derived; FX-derived totals may differ by up to 0.01 per line summed.
* Show your working: the rows (ids / dates / amounts) that make up each figure.
* Decisions about which authority pays for what belong to the Accountable Officer; cite §7 when a rule exists.
