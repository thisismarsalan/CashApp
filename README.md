# CashFlow — Personal Finance Manager

A complete, production personal finance web application for tracking **income, expenses and savings in PKR (Rs.)**, with a WhatsApp-inspired AI chat assistant that records transactions from natural messages in **English, Urdu (script) and Roman Urdu**.

No login page is required for this personal-use app. All database and AI credentials live **server-side only** in environment variables and are never exposed to the browser.

## Features

- **Dashboard** — Total Income, Total Expenses, Current Balance, Total Savings, Monthly Income and Monthly Expenses, all updating automatically on every add/edit/delete, plus charts and recent transactions.
- **Income management** — Freelancing, Salary, Part-Time Job and Other Income with per-source totals, overall earnings, and monthly/yearly comparisons.
- **Expense management** — Fuel, Household Expenses, Miscellaneous, Other Expenses, plus fully custom expense categories. Daily, monthly and yearly breakdowns.
- **Savings module** — deposits and withdrawals kept completely separate from income/expenses, total savings, full history, and 12-month growth chart.
- **AI chat assistant** — WhatsApp-style chat. Type e.g. “Aaj 2000 ka petrol dalwaya”, “Today I received 50,000 salary”, “3000 savings mein transfer kiye” and the transaction is structured, categorised, dated and saved instantly. When the interpretation is uncertain, a preview card asks you to confirm before saving — amounts and dates are never invented. Amounts stated in dollars are recorded in USD and kept out of PKR totals rather than converted with an invented rate. Balance questions (“Iss month kitna kharcha hua?”) are answered from your data.
  - With `OPENAI_API_KEY` set (OpenAI-compatible endpoint), an LLM performs the interpretation and its result is cross-checked against your message.
  - Without a key, a built-in multilingual parser (tested in `tests/parser.test.ts`) handles English/Urdu/Roman Urdu.
- **Monthly & annual reports** — any month/year selectable: totals received/spent, net cash flow, savings, income-by-source and expense-by-category breakdowns, transaction history, and a 12-month comparison chart.
- **Excel export (.xlsx)** — Summary, Income, Expenses, Savings, Monthly Summary and Yearly Summary sheets (all-data, per-month and per-year exports).
- **Backup & restore** — full JSON backup download, one-click cloud backup (database snapshot + Supabase Storage file copy), a daily scheduled backup via Vercel Cron, backup history, and restore by uploading a backup file (merge or replace).
- **Persistent database** — Supabase Postgres (`cashflow_transactions`, `cashflow_backups`) with RLS enabled; only the server-side service-role key can access the tables. Data survives refreshes and redeployments.
- Fully responsive (desktop, tablet, mobile bottom navigation), English UI, PKR default currency.

## Tech stack

Next.js 15 (App Router) · React 19 · TypeScript · Supabase Postgres + Storage · SheetJS (`xlsx`) for Excel · custom SVG charts · Lucide icons. Deployed on Vercel.

## Local development

```bash
npm install
cp .env.example .env.local   # fill in your Supabase values (server-side only)
npm run dev                  # http://localhost:3000
```

### Database setup

1. Create/select a Supabase project.
2. Apply `supabase/migrations/20261231061044_create_cashflow_tables.sql` (SQL editor or `supabase db push`). It creates the `cashflow_*` tables with RLS enabled and the private `cashflow-backups` storage bucket.
3. Copy the project URL and **service_role** key into `.env.local` (server-side only — never `NEXT_PUBLIC_`).

### AI provider (optional)

Set `OPENAI_API_KEY` (and optionally `OPENAI_BASE_URL` / `OPENAI_MODEL`) on the server to enable LLM interpretation. With no key, the built-in parser is used automatically.

### Daily automatic backup

`vercel.json` registers a daily Vercel Cron (`/api/cron/backup`). Set `CRON_SECRET` in the environment; Vercel Cron sends it automatically as a Bearer token.

## Tests

```bash
npm test   # parser tests: spec examples in English / Roman Urdu / Urdu script
```

## Project structure

```
app/
  page.tsx                 Dashboard, Income, Expenses, Savings, Reports, Assistant, Backup views
  api/transactions/        CRUD (GET/POST/PATCH/DELETE, bulk load)
  api/chat/                AI chat: interpret → save or preview/clarify; balance questions
  api/backup/              Create/list cloud backups
  api/export/  api/import/ Full JSON export / restore (merge or replace)
  api/cron/backup/         Scheduled daily backup (secret-protected)
  api/health/              Database + AI configuration status
components/  ChatPanel (WhatsApp-style), TxForm modal, SVG charts
lib/         finance.ts (totals/reports math), parser.ts (multilingual parser),
             server/db.ts (Supabase), server/ai.ts (LLM + fallback)
supabase/migrations/       Applied schema
tests/parser.test.ts
```

## Security note

This is a single-user, no-login personal app as specified: anyone who knows the production URL can use it. Keep the URL private, and never commit `.env.local` or expose the service-role/AI keys client-side.

## Deployment

Push to GitHub and connect the repository in Vercel with the environment variables from `.env.example` set for Production. The daily cron in `vercel.json` provides scheduled backups.
