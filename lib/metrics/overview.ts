import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { getSkuMetrics } from "./skus";

/**
 * Home dashboard aggregates. All money in cents, deductions negative. These are
 * read-only server-side queries used by the `/` page.
 */

export interface RecentChanges {
  new_settlements: number;
  new_settlement_deposit_cents: number;
  new_reimbursements: number;
  new_reimbursement_cents: number;
  units_sold_24h: number;
  units_returned_24h: number;
  new_invoices: number;
}

export interface DashboardKpis {
  amazon_deposits_cents: number; // sum of settlement deposits (cash in)
  cash_committed_cents: number; // open PO balances + deposits paid (cash out committed)
  units_sold_7d: number;
  units_sold_prev_7d: number;
  net_income_mtd_cents: number;
  sold_out_skus: number;
  restock_skus: number;
}

const DAY_MS = 86_400_000;

export async function getRecentChanges(): Promise<RecentChanges> {
  const db = getDb();
  const since = new Date(Date.now() - DAY_MS).toISOString();

  const settlementsRes = await db.execute(sql`
    SELECT COUNT(*)::int AS n, COALESCE(SUM(deposit_amount_cents),0)::bigint AS dep
    FROM settlements WHERE ingested_at >= ${since}
  `);
  const reimbRes = await db.execute(sql`
    SELECT COUNT(*)::int AS n, COALESCE(SUM(amount_cents),0)::bigint AS amt
    FROM reimbursements WHERE approval_date >= ${since.slice(0, 10)}
  `);
  const movesRes = await db.execute(sql`
    SELECT
      COALESCE(SUM(CASE WHEN lower(transaction_type)='order' AND lower(amount_description)='principal' THEN quantity ELSE 0 END),0)::int AS sold,
      COALESCE(SUM(CASE WHEN lower(transaction_type)='refund' AND lower(amount_description)='principal' THEN abs(quantity) ELSE 0 END),0)::int AS returned
    FROM settlement_transactions WHERE posted_date >= ${since}
  `);
  const invoicesRes = await db.execute(sql`
    SELECT COUNT(*)::int AS n FROM uploaded_files
    WHERE file_type = 'po-invoice' AND uploaded_at >= ${since}
  `);

  const s = settlementsRes.rows[0] as Record<string, unknown>;
  const r = reimbRes.rows[0] as Record<string, unknown>;
  const m = movesRes.rows[0] as Record<string, unknown>;
  const inv = invoicesRes.rows[0] as Record<string, unknown>;

  return {
    new_settlements: Number(s?.n ?? 0),
    new_settlement_deposit_cents: Number(s?.dep ?? 0),
    new_reimbursements: Number(r?.n ?? 0),
    new_reimbursement_cents: Number(r?.amt ?? 0),
    units_sold_24h: Number(m?.sold ?? 0),
    units_returned_24h: Number(m?.returned ?? 0),
    new_invoices: Number(inv?.n ?? 0),
  };
}

async function unitsSoldBetween(startMs: number, endMs: number): Promise<number> {
  const db = getDb();
  const start = new Date(startMs).toISOString();
  const end = new Date(endMs).toISOString();
  const res = await db.execute(sql`
    SELECT COALESCE(SUM(CASE WHEN lower(transaction_type)='order' AND lower(amount_description)='principal' THEN quantity
                             WHEN lower(transaction_type)='refund' AND lower(amount_description)='principal' THEN -abs(quantity)
                             ELSE 0 END),0)::int AS n
    FROM settlement_transactions
    WHERE posted_date >= ${start} AND posted_date < ${end}
  `);
  return Number((res.rows[0] as Record<string, unknown>)?.n ?? 0);
}

export async function getKpis(): Promise<DashboardKpis> {
  const db = getDb();
  const now = Date.now();

  const [units7d, unitsPrev7d] = await Promise.all([
    unitsSoldBetween(now - 7 * DAY_MS, now),
    unitsSoldBetween(now - 14 * DAY_MS, now - 7 * DAY_MS),
  ]);

  // Amazon deposits (cash in).
  const depRes = await db.execute(sql`
    SELECT COALESCE(SUM(deposit_amount_cents),0)::bigint AS dep FROM settlements
  `);
  const amazon_deposits_cents = Number(
    (depRes.rows[0] as Record<string, unknown>)?.dep ?? 0,
  );

  // Cash committed: deposits paid + balance due on non-closed POs.
  const commitRes = await db.execute(sql`
    SELECT COALESCE(SUM(deposit_paid_cents),0)::bigint AS paid,
           COALESCE(SUM(CASE WHEN state <> 'closed' THEN balance_due_cents ELSE 0 END),0)::bigint AS due
    FROM purchase_orders
  `);
  const commit = commitRes.rows[0] as Record<string, unknown>;
  const cash_committed_cents =
    Number(commit?.paid ?? 0) + Number(commit?.due ?? 0);

  // Net income MTD = net_sales + fees + net_commission + cogs (all summed,
  // deductions negative). COGS comes from per-SKU metrics scoped to MTD units.
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const plRes = await db.execute(sql`
    SELECT
      COALESCE(SUM(CASE WHEN lower(amount_description)='principal' THEN amount_cents ELSE 0 END),0)::bigint AS net_sales,
      COALESCE(SUM(CASE WHEN lower(transaction_type)='order' AND lower(amount_description)='fbaperunitfulfillmentfee' THEN amount_cents ELSE 0 END),0)::bigint AS fba_fee,
      COALESCE(SUM(CASE WHEN lower(amount_description)='commission' THEN amount_cents ELSE 0 END),0)::bigint AS commission,
      COALESCE(SUM(CASE WHEN lower(amount_description)='refundcommission' THEN amount_cents ELSE 0 END),0)::bigint AS refund_admin
    FROM settlement_transactions
    WHERE posted_date >= ${monthStart.toISOString()}
  `);
  const pl = plRes.rows[0] as Record<string, unknown>;

  // COGS MTD: net units sold this month per SKU * landed cost.
  const cogsRes = await db.execute(sql`
    WITH sold AS (
      SELECT msku,
        SUM(CASE WHEN lower(transaction_type)='order' AND lower(amount_description)='principal' THEN quantity
                 WHEN lower(transaction_type)='refund' AND lower(amount_description)='principal' THEN -abs(quantity)
                 ELSE 0 END) AS net_units
      FROM settlement_transactions
      WHERE msku IS NOT NULL AND posted_date >= ${monthStart.toISOString()}
      GROUP BY msku
    ),
    cost AS (
      SELECT DISTINCT ON (msku) msku, landed_cost_cents
      FROM landed_costs ORDER BY msku, effective_date DESC
    )
    SELECT COALESCE(SUM(s.net_units * COALESCE(c.landed_cost_cents,0)),0)::bigint AS cogs
    FROM sold s LEFT JOIN cost c ON c.msku = s.msku
  `);
  const cogs_cents = -Number(
    (cogsRes.rows[0] as Record<string, unknown>)?.cogs ?? 0,
  );

  const net_income_mtd_cents =
    Number(pl?.net_sales ?? 0) +
    Number(pl?.fba_fee ?? 0) +
    Number(pl?.commission ?? 0) +
    Number(pl?.refund_admin ?? 0) +
    cogs_cents;

  // Sold-out / restock counts from SKU metrics.
  const skuMetrics = await getSkuMetrics();
  const sold_out_skus = skuMetrics.filter((s) => s.units_sellable === 0).length;
  const restock_skus = skuMetrics.filter(
    (s) => s.units_sellable > 0 && s.units_sellable < 10,
  ).length;

  return {
    amazon_deposits_cents,
    cash_committed_cents,
    units_sold_7d: units7d,
    units_sold_prev_7d: unitsPrev7d,
    net_income_mtd_cents,
    sold_out_skus,
    restock_skus,
  };
}
