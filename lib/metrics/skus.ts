import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";

/**
 * Shared SKU metrics computed from settlement transactions + inventory
 * snapshots + landed costs. Used by the /skus pages and the findings engine.
 * All money in cents; deductions negative.
 *
 * net_units_sold and refund rates come straight from Order/Refund Principal
 * lines (the canonical definition), never derived from inventory deltas.
 */

export interface SkuMetricRow {
  msku: string;
  brand: string | null;
  product_name: string | null;
  units_sold_gross: number;
  units_refunded: number;
  units_sold_net: number;
  gross_sales_cents: number;
  net_sales_cents: number;
  units_sellable: number;
  units_unsellable: number;
  landed_cost_cents: number; // latest per-unit landed cost (positive), 0 if none
  cogs_cents: number; // negative
  gross_margin_cents: number; // net_sales + cogs (cogs negative)
}

/**
 * Per-SKU rollup. Joins:
 *  - settlement_transactions for units + sales (Principal lines)
 *  - latest fba snapshot per condition for sellable/unsellable
 *  - latest landed_costs row per msku for COGS
 */
export async function getSkuMetrics(): Promise<SkuMetricRow[]> {
  const db = getDb();
  const rows = await db.execute(sql`
    WITH sales AS (
      SELECT
        st.msku AS msku,
        SUM(CASE WHEN lower(st.transaction_type) = 'order'
                  AND lower(st.amount_description) = 'principal'
                 THEN st.quantity ELSE 0 END) AS units_sold_gross,
        SUM(CASE WHEN lower(st.transaction_type) = 'refund'
                  AND lower(st.amount_description) = 'principal'
                 THEN abs(st.quantity) ELSE 0 END) AS units_refunded,
        SUM(CASE WHEN lower(st.transaction_type) = 'order'
                  AND lower(st.amount_description) = 'principal'
                 THEN st.amount_cents ELSE 0 END) AS gross_sales_cents,
        SUM(CASE WHEN lower(st.amount_description) = 'principal'
                 THEN st.amount_cents ELSE 0 END) AS net_sales_cents
      FROM settlement_transactions st
      WHERE st.msku IS NOT NULL
      GROUP BY st.msku
    ),
    latest_snapshot AS (
      SELECT msku, MAX(snapshot_date) AS snapshot_date
      FROM fba_inventory_snapshots
      WHERE msku IS NOT NULL
      GROUP BY msku
    ),
    inv AS (
      SELECT f.msku,
        SUM(CASE WHEN lower(f.condition_type) = 'new' THEN f.quantity ELSE 0 END) AS units_sellable,
        SUM(CASE WHEN lower(f.condition_type) <> 'new' THEN f.quantity ELSE 0 END) AS units_unsellable
      FROM fba_inventory_snapshots f
      JOIN latest_snapshot ls
        ON ls.msku = f.msku AND ls.snapshot_date = f.snapshot_date
      GROUP BY f.msku
    ),
    latest_cost AS (
      SELECT DISTINCT ON (msku) msku, landed_cost_cents
      FROM landed_costs
      ORDER BY msku, effective_date DESC
    )
    SELECT
      s.msku,
      sk.brand,
      sk.product_name,
      COALESCE(sales.units_sold_gross, 0) AS units_sold_gross,
      COALESCE(sales.units_refunded, 0) AS units_refunded,
      COALESCE(sales.units_sold_gross, 0) - COALESCE(sales.units_refunded, 0) AS units_sold_net,
      COALESCE(sales.gross_sales_cents, 0) AS gross_sales_cents,
      COALESCE(sales.net_sales_cents, 0) AS net_sales_cents,
      COALESCE(inv.units_sellable, 0) AS units_sellable,
      COALESCE(inv.units_unsellable, 0) AS units_unsellable,
      COALESCE(lc.landed_cost_cents, 0) AS landed_cost_cents
    FROM (
      SELECT msku FROM sales
      UNION SELECT msku FROM inv
      UNION SELECT msku FROM skus
    ) s
    LEFT JOIN sales ON sales.msku = s.msku
    LEFT JOIN inv ON inv.msku = s.msku
    LEFT JOIN latest_cost lc ON lc.msku = s.msku
    LEFT JOIN skus sk ON sk.msku = s.msku
    WHERE s.msku IS NOT NULL
    ORDER BY net_sales_cents DESC
  `);

  return (rows.rows as Record<string, unknown>[]).map((r) => {
    const units_sold_net = Number(r.units_sold_net ?? 0);
    const landed_cost_cents = Number(r.landed_cost_cents ?? 0);
    const net_sales_cents = Number(r.net_sales_cents ?? 0);
    const cogs_cents = -(units_sold_net * landed_cost_cents);
    return {
      msku: String(r.msku),
      brand: (r.brand as string) ?? null,
      product_name: (r.product_name as string) ?? null,
      units_sold_gross: Number(r.units_sold_gross ?? 0),
      units_refunded: Number(r.units_refunded ?? 0),
      units_sold_net,
      gross_sales_cents: Number(r.gross_sales_cents ?? 0),
      net_sales_cents,
      units_sellable: Number(r.units_sellable ?? 0),
      units_unsellable: Number(r.units_unsellable ?? 0),
      landed_cost_cents,
      cogs_cents,
      gross_margin_cents: net_sales_cents + cogs_cents,
    };
  });
}
