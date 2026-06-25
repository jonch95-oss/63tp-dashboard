/**
 * COGS computation. CRITICAL RULE: COGS = net_units_sold × landed_cost_per_unit,
 * summed across SKUs. NEVER `purchases - ending_inventory` (that conflates the
 * balance sheet with the income statement — the original Excel bug).
 *
 * COGS is returned as a NEGATIVE number (it is a deduction), consistent with the
 * project-wide sign convention so it sums cleanly into net income.
 */

export interface SkuUnitsAndCost {
  msku: string;
  net_units_sold: number;
  landed_cost_cents: number; // per-unit landed cost (positive)
}

export interface CogsResult {
  cogs_cents: number; // negative
  per_sku: Array<{ msku: string; units: number; cogs_cents: number }>;
}

export function computeCogs(rows: SkuUnitsAndCost[]): CogsResult {
  const per_sku: CogsResult["per_sku"] = [];
  let total = 0;
  for (const r of rows) {
    // Negative: a cost. If we have no landed cost on file, contributes 0 and the
    // caller should surface a finding rather than silently understating COGS.
    const lineCogs = -(r.net_units_sold * r.landed_cost_cents);
    total += lineCogs;
    per_sku.push({ msku: r.msku, units: r.net_units_sold, cogs_cents: lineCogs });
  }
  return { cogs_cents: total, per_sku };
}
