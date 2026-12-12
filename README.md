# MWO Finance

The finance books of a Migrant Workers Office (MWO) post: the **Regular Fund** and the **VF Collection Fund**, the
ADA / ADL authorities behind every sub-account, the sub-account trackers, and the monthly liquidation reports (CDRec,
CDReg, Summary of Cash Disbursements, bank reconciliation).

This is a **clean copy for a new post**: no ADAs, no ADLs, no transactions, no statement lines and no names. The post
sets up its own bank accounts, sub-accounts, currency, time zone and people, then enters its own authorities and
opening balances. The accounting rules — above all **FIFO on ADAs and ADLs** — are the same for every post and are
built in (`docs/accounting-rules.md`).

**Contents:** [What the new post needs](#1-what-the-new-post-needs) ·
[Deploy it](#2-deploy-it) · [Set up the post in the app](#3-set-up-the-post-in-the-app) ·
[Day to day](#4-day-to-day) · [Running it on your own computer](#5-running-it-on-your-own-computer) ·
[For developers](#6-for-developers)

---

## 1. What the new post needs

Create these **in the post's own name** (an office email address, not a personal one), so the post keeps control
when staff rotate:

| Account | What it is for | Where |
|---|---|---|
| **Google account** for the office | Signing in to everything below, and the first Admin of the app | accounts.google.com |
| **GitHub** | Holds the post's private copy of the code | github.com |
| **Vercel** | Runs the app on the internet | vercel.com (sign up with GitHub) |
| **Neon Postgres** | The database the books are kept in | Added from inside Vercel (step 2.2) — no separate sign-up needed |
| **Google Cloud project** | Lets staff "Sign in with Google" | console.cloud.google.com |

You will also need, from the office's records:

* the **bank accounts**: for each, its bank, account number, and whether it is the **Regular Fund** (ADAs are
  remitted into it) or the **VF Collection Fund** (verification fees are collected into it, ADLs are drawn on it);
* the **local currency** (the cash held besides USD — SGD, MYR, HKD …) and the post's **time zone**;
* the **first year** the books will cover, and the position on 1 January of that year: the balance of each bank
  account per sub-account, and the cash on hand per sub-account with the authority and rate it was drawn at;
* the **ADAs and ADLs** in force: reference, dates issued and received, amount, and how it splits across sub-accounts;
* the **people**: who signs in and in what role, and the names printed on reports (accountable officer, prepared by,
  certified correct).

## 2. Deploy it

### 2.1 Copy the code into the post's GitHub

1. Sign in to GitHub as the post. Create a new **private** repository (for example `mwo-<post>-finance`).
2. Copy this branch (`new-clean`) into it, as its `main` branch. From a computer with git:
   ```bash
   git clone --branch new-clean --single-branch <this repository's URL> mwo-finance
   ```
   ```bash
   cd mwo-finance
   ```
   ```bash
   git remote set-url origin <the post's new repository URL>
   ```
   ```bash
   git push origin new-clean:main
   ```

### 2.2 Create the Vercel project and the database

1. In Vercel: **Add New → Project**, import the post's repository. Framework: Next.js (detected). If Vercel deploys
   straight away, that first build stops with "DATABASE_URL is not set" — expected; redeploy after 2.2–2.4.
2. In the project: **Storage → Create Database → Neon (Postgres)**, and connect it to the project for all
   environments. This adds `DATABASE_URL` to the project's environment variables.

### 2.3 Google sign-in

1. In the Google Cloud console, create a project (for example "MWO <post> Finance").
2. **APIs & Services → OAuth consent screen**: user type *External*, app name, the office email as support and
   developer contact. Publish it ("In production"): while it is in *Testing*, only the test users listed there can
   sign in. (Who may use the app is decided by the app's own user list, not by Google.)
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**, type *Web application*:
   * Authorized JavaScript origin: `https://<your-app>.vercel.app` (and your own domain, if you add one)
   * Authorized redirect URI: `https://<your-app>.vercel.app/api/auth/callback/google`
4. Keep the **Client ID** and **Client secret** for the next step.

### 2.4 Environment variables

In Vercel: **Project → Settings → Environment Variables**, for *Production* (and *Preview* if you use it):

| Name | Value |
|---|---|
| `DATABASE_URL` | Already set by the Neon integration (2.2). |
| `AUTH_SECRET` | A long random string. Make one with `openssl rand -base64 32` (or `npx auth secret`). |
| `AUTH_GOOGLE_ID` | The OAuth Client ID (2.3). |
| `AUTH_GOOGLE_SECRET` | The OAuth Client secret (2.3). |
| `AUTH_BOOTSTRAP_ADMIN` | The Google email of the post's **first Admin**. |

Never commit these values to the repository.

### 2.5 Deploy

**Deployments → Redeploy** (or push to `main`). The build runs the database migrations first
(`npm run vercel-build`), which create the tables and the new post's defaults:

* bank accounts **VF-BANK** (VF Collection Fund) and **MOOE-BANK** (Regular Fund), and cash on hand in the local
  currency and in USD;
* sub-accounts **MOOE**, **AF** (AKSYON Fund), **MWRC**, **LH-ATN**, **LH-REG**, plus the built-in VF-POOL,
  MAINT and INT-ADJ;
* the ten UACS object codes of the MOOE CDReg and the eight AKSYON Fund columns.

There are no authorities, transactions or statement lines.

### 2.6 First sign-in

Open the app and **Sign in with Google** using the `AUTH_BOOTSTRAP_ADMIN` account. Because no Admin exists yet, that
account becomes the first Admin. (It only works while there is no active Admin, so leaving the variable set is
harmless.) Everyone else is added by that Admin in the app.

## 3. Set up the post in the app

The Overview shows **Finish setting up the post** until the post's settings are complete. Work through
**Settings** in this order:

1. **Post & currency** — the post's name (e.g. *MWO Kuala Lumpur*), the **local currency** code (e.g. *MYR*), the
   **time zone** (e.g. *Asia/Kuala_Lumpur*) and the **first year of the books**.
   * The time zone decides what "today" is: the date a new entry starts with and the liquidation month it goes in.
     Set it before anyone enters anything, or entries made early in the morning can land on the previous day.
   * The currency labels every local-currency amount, rate ("MYR per 1 USD"), report column and voucher. It can be
     changed later; amounts already entered are relabelled, not converted, and a reason is asked for. Reports
     already saved keep the currency they were made in.
2. **Accounts & fund sources** — the post's bank accounts.
   * Rename **VF-BANK** and **MOOE-BANK** and enter their account numbers, or delete them and add your own. Each bank
     account is either *Regular Fund* or *VF Collection Fund*. Add as many as the post has.
   * The **code** (e.g. `PNB-1615`) is how every entry names the account and cannot change once added; an account
     can be deleted only while nothing uses it. Cash on hand (local and USD) is built in.
3. **Sub-accounts** — review **MOOE, AF, MWRC, LH-ATN, LH-REG**, and add or delete to match the post.
   * **Category** decides the reports and the page: *MOOE* (CDRec + CDReg by UACS), *AKSYON Fund* (AF templates),
     *Local hire* (CDRec + staff list), *Other* (CDRec only).
   * **Usual authority** decides where its page withdraws cash from: an *ADL* from the VF Collection Fund, an *ADA*
     from the sub-account's money in the Regular Fund. **Home account** picks which bank account when there are
     several of that kind.
   * A sub-account can be deleted only while nothing uses it; retire one with history by unticking **Active**.
4. **Categories & programs** — add the UACS object codes the post uses beyond the ten defaults (they go under OTHERS
   on the CDReg), and the WFP programs MOOE spending is grouped by.
5. **Users & access** — add each staff member's Google email with a role: *Admin* (everything, approves drafts),
   *Staff* (enters drafts), *Viewer* (reads), *Auditor* (the Audit view only).
6. **Reports → Names** — the entity name, accountable officer, prepared by (MOOE and AKSYON Fund), certified correct.
7. **Payors** and **Local hires** — staff who may pay office expenses personally; the local hires' payslip sheet.
8. **ADAs & ADLs** — enter each authority in force, with a line per sub-account for the first year of the books.
   * The **date received** matters: cash is drawn and spent **first in, first out by the date the authority was
     received** (rulebook §6).
   * For an ADA, filling in *Amount actually received* posts the remittance and any shortfall for you.
9. **Ledgers → New entry → Opening balance** — the position on 1 January of the first year:
   * each sub-account's balance in each bank account;
   * each sub-account's cash on hand, **one entry per authority and rate** it was drawn under, so the FIFO lots start
     right. Leave out an authority that is already fully spent.
10. **Ledgers → Bank statements** — type the statement lines, then check **Overview → Checks**: C1 (bank tie) and
    C3 (authorities tie to the money held) should pass before the first report is made.

## 4. Day to day

* **Sub-accounts** (in the menu) — each sub-account's page: cash on hand by rate, what is left to withdraw, and
  every receipt and payment. *Debit* = cash withdrawn under an authority; *credit* = a payment. A payment takes the
  rate and authority of the oldest cash still held and is split across two authorities when it is bigger than the
  oldest lot — you are shown the split before it is saved.
* **Ledgers** — every transaction; Staff entries are drafts until an Admin approves them. Bank statement lines and
  their matching.
* **Reports** — CDRec, CDReg, Summary of Cash Disbursements per sub-account and liquidation month; the bank
  reconciliation per bank account. Print or save as PDF; mark the copy that was submitted.
* **Settings → Lock liquidation months** once a month is reported; **Close year** at year end (back up first).
* **Settings → Save data** downloads a full backup of the books.

## 5. Running it on your own computer

Needs Node.js 22 or later. The database is PGlite (Postgres in a folder), so nothing else needs installing.

```bash
npm install
```
```bash
cp .env.example .env.local
```

In `.env.local` set `AUTH_SECRET` to any long random string and `AUTH_BOOTSTRAP_ADMIN` to your email, keep
`AUTH_DEV_LOGIN=1`, then:

```bash
npm run db:migrate
```
```bash
npm run dev
```

Open http://localhost:3000 and use **Development login** with the `AUTH_BOOTSTRAP_ADMIN` email (the development
login never works in production). To point the local app at the live database instead, put the Neon
`DATABASE_URL` in `.env.local` — the scripts then refuse to write to it unless given `--live`.

## 6. For developers

```bash
npm test          # engine, FIFO and setup tests (no office data needed)
```
```bash
npm run typecheck
```
```bash
npm run lint
```

| Path | What |
|---|---|
| `docs/accounting-rules.md` | **The specification.** Accounts, sub-accounts, authorities, the Ledger movement model, FIFO cash lots, reports, bank reconciliation, checks. |
| `docs/app-requirements.md` | What the app must show and do. |
| `src/lib/engine/` | The accounting engine — pure TypeScript, money in integer cents, no I/O. |
| `src/lib/db/` | Database schema (Drizzle) and queries. `drizzle/` holds the migrations; `0001_new_post_defaults.sql` is the new post's defaults. |
| `src/lib/dal/` | Data access with the role checks; every page and action goes through it. |
| `src/lib/post.ts` | The post's settings: name, local currency, time zone, first year. |
| `src/app/` | The pages (Next.js App Router). `sub-accounts/[fund]` is the tracker page of every sub-account. |
| `tests/` | Synthetic tests: FIFO, accounts, setup of a fresh database, local hires, caching. |

* **Changing the database:** edit `src/lib/db/schema.ts`, run `npm run db:generate`, commit the new migration in
  `drizzle/`. Vercel applies it on the next deploy.
* **The post's logo:** replace `public/logo.png`, `src/app/icon.png` and `src/app/apple-icon.png` (512×512 PNG) with
  the post's seal.
* **Adding a user from the command line** (rarely needed): `npm run db:users -- "Name|email|ADMIN"`.
* **Office data stays out of the repository.** The books contain financial records and OFW beneficiary names; they
  live only in the database and in backups the Admin downloads. `.gitignore` keeps `data/`, `.env*` and spreadsheets
  out of git.
