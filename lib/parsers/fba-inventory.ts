import { parseDelimited } from "./delimited";
import {
  headerAccessor,
  type FbaInventoryParseResult,
  type ParsedFbaInventoryRow,
} from "./types";

/**
 * Parse the Amazon Fulfilled Inventory (FBA) snapshot CSV. Columns:
 *   seller-sku, fulfillment-channel-sku, asin, condition-type,
 *   Warehouse-Condition-code, Quantity Available.
 *
 * This is a point-in-time snapshot — there is no date column in the file, so
 * the caller supplies snapshot_date (defaults to today). Uniqueness is
 * (snapshot_date, msku, condition_type).
 */
export function parseFbaInventory(
  text: string,
  snapshotDate?: string,
): FbaInventoryParseResult {
  const snapshot_date = snapshotDate ?? todayYMD();
  const records = parseDelimited(text, { delimiter: "," });
  const rows: ParsedFbaInventoryRow[] = [];

  for (const rec of records) {
    const get = headerAccessor(rec);
    const msku = get("seller-sku", "sku", "msku") || null;
    if (!msku) continue;
    const asin = get("asin") || null;
    const condition_type =
      get("condition-type", "conditiontype") || "New";
    const qtyRaw = get("Quantity Available", "quantity-available", "quantity");
    const quantity = parseInt(qtyRaw || "0", 10);

    rows.push({
      snapshot_date,
      msku,
      asin,
      condition_type,
      quantity: Number.isFinite(quantity) ? quantity : 0,
    });
  }

  return { kind: "fba-inventory", snapshot_date, rows };
}

function todayYMD(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
