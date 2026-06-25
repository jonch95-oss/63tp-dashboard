# 63tp-dashboard — 63 Trading Partners FBA Dashboard (Phase 1)

Automates the manual Excel dashboard for an Amazon FBA business: consolidates
Amazon settlement reports, inventory data, vendor invoices, and (later) Melio
payments into a single operational dashboard with a deterministic findings
engine.

**Stack:** Next.js 15 (App Router) · TypeScript (strict) · Drizzle ORM ·
Neon Postgres · Vercel Blob · Tailwind · Vitest. Matches the Icon CRM stack.

## Core accounting invariants (enforced in code)

These exist because the original Excel dashboard had a sign-flip bug that
overstated net income by ~$46K. Do not break them.

1. **All money is INTEGER cents.** Never floats. Conversion goes through
   `lib/money.ts#toCents` which always `Math.round(value * 100)`.
2. **All deductions are NEGATIVE** (fees, commission, refunds, COGS, OpEx).
   Subtotals are always `SUM()`. Never `gross - fee`.
3. **COGS = net_units_sold × landed_cost_per_unit, summed per SKU.** Never
   `purchases − ending_inventory` (`lib/accounting/cogs.ts`).
4. **Net commission = commission + commission_returned + refund_admin** — three
   separate settlement line items, summed (`lib/accounting/settlement-metrics.ts`).
5. **Idempotent ingestion.** Deterministic primary keys (`lib/hash.ts`) + `ON
   CONFLICT DO NOTHING` mean re-uploading a file is always safe.
6. **Audit trail.** Every financial insert/update writes to `audit_log`
   (`lib/audit.ts`).
7. **EUR (non-USD) POs** store native amount + currency + FX rate + USD amount,
   with the FX rate locked at PO date.

## Project layout

```
app/                     Next.js App Router pages + API routes
  api/upload/<type>/     6 upload routes (4 parsing, 2 stub)
  api/login, api/findings/run
  page.tsx               Dashboard home (24h changes, KPIs, critical findings)
  settlements, skus, inventory, pos, findings, landed-costs, uploads, settings
components/               UI primitives (Card, Badge, Table) + client forms
db/
  schema/                Drizzle tables (one file per domain)
  migrations/            Generated SQL migrations
  client.ts, migrate.ts
lib/
  money.ts, hash.ts, dates.ts, auth.ts, blob.ts, safe.ts
  parsers/               Pure file parsers (settlement, inventory-ledger,
                         fba-inventory, reimbursements) + delimited CSV/TSV
  accounting/            Pure P&L math (settlement-metrics, cogs)
  ingest/                Idempotent DB ingest per type + dispatcher
  metrics/               Read-side aggregation queries (skus, overview)
  findings/              5 deterministic rules + runner
  actions/               Server actions (POs, landed costs, findings)
```

## Local development

```bash
pnpm install
cp .env.example .env.local      # then fill in the values below
pnpm db:generate                # (already committed) regenerate if schema changes
pnpm db:migrate                 # apply migrations to your Neon DB
pnpm dev                        # http://localhost:3000
```

### Required environment variables

| Var | Purpose |
|-----|---------|
| `DATABASE_URL` | Neon Postgres connection string |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob (raw file archive) |
| `ANTHROPIC_API_KEY` | Set up now; first used in Phase 2 (PDF parsing) |
| `NEXT_PUBLIC_APP_URL` | App base URL |
| `APP_PASSWORD` | Single-user login gate (Phase 1) |

If `DATABASE_URL` is unset the UI still loads and shows a friendly "configure
your database" banner instead of crashing.

## Upload pipeline

`POST /api/upload/<type>` accepts multipart form-data (`files` field, multiple
allowed / drag-and-drop). Each upload: archives the raw file to Vercel Blob →
creates an `uploaded_files` row → parses + ingests inline (4 Amazon types) →
runs the findings engine. `po-invoice` (PDF) and `melio` (CSV) are Phase-1
stubs: stored only.

| Route | Format | Phase 1 |
|-------|--------|---------|
| `/api/upload/settlement` | Settlement V2 flat file (TSV) | parse + ingest |
| `/api/upload/inventory-ledger` | Inventory Ledger (CSV, MM/DD/YYYY) | parse + ingest |
| `/api/upload/fba-inventory` | Fulfilled Inventory (CSV) | parse + ingest |
| `/api/upload/reimbursements` | Reimbursements (CSV, YYYY-MM-DD) | parse + ingest |
| `/api/upload/po-invoice` | Vendor invoice (PDF) | **stub** (manual entry) |
| `/api/upload/melio` | Melio payments (CSV) | **stub** (Phase 3) |

## Findings engine

Five deterministic rules run after every ingest (`lib/findings/rules.ts`),
deduped against open findings so re-runs don't spam:

1. `restock_urgent` — sellable < 10 and >1/day (critical < 7 days supply)
2. `reimbursement_unfiled` — inventory losses with no reimbursement in 30 days
3. `po_balance_due` — fully-invoiced PO with balance due, delivered > 7 days ago
4. `inventory_shortage_vendor` — received < 95% of invoiced units
5. `anomalous_refund_rate` — last-7d refund rate > 2× lifetime

## Testing

```bash
pnpm test        # vitest: parsers, money, accounting, idempotency, round-trip
pnpm typecheck   # tsc --noEmit (strict)
pnpm build       # next build
```

> The parser tests use **synthetic fixtures** faithful to the documented Amazon
> formats. Per the brief, re-validate them against the real sample files once
> they're dropped at `~/projects/63tp-dashboard-samples/` — the parsers use
> case/space-insensitive header matching to absorb minor header quirks.

## Not in Phase 1

SP-API, Gmail, Claude PDF parsing, Melio reconciliation, Excel regeneration,
LLM Q&A. The schema and routes are designed so these plug in without changing
the parser/ingest contracts.
