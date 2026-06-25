import { parseDelimited } from "./delimited";
import { deterministicId } from "../hash";
import { parseDateMDY } from "../dates";
import {
  headerAccessor,
  type InventoryLedgerParseResult,
  type ParsedInventoryLedgerRow,
} from "./types";

/**
 * Parse the Amazon Inventory Ledger (detailed view) CSV. Dates are MM/DD/YYYY
 * (specified explicitly — never auto-detected). Event types we care about:
 * Receipts, Shipments, CustomerReturns, Adjustments, WhseTransfers,
 * VendorReturns.
 *
 * Deterministic id = hash(event_date, msku, event_type, reference_id, quantity).
 */
export function parseInventoryLedger(text: string): InventoryLedgerParseResult {
  const records = parseDelimited(text, { delimiter: "," });
  const rows: ParsedInventoryLedgerRow[] = [];

  for (const rec of records) {
    const get = headerAccessor(rec);
    const dateRaw = get("Date", "event-date", "date");
    const event_date = parseDateMDY(dateRaw);
    if (!event_date) continue; // skip rows without a usable date

    const msku = get("MSKU", "seller-sku", "sku", "fnsku") || null;
    const asin = get("ASIN", "asin") || null;
    const event_type = get("Event Type", "event-type", "eventtype") || null;
    const reference_id =
      get("Reference ID", "reference-id", "referenceid") || null;
    const quantityRaw = get("Quantity", "quantity");
    const quantity = parseInt(quantityRaw || "0", 10);
    const fulfillment_center =
      get("Fulfillment Center", "fulfillment-center", "fc") || null;
    const disposition = get("Disposition", "disposition") || null;
    const reason = get("Reason", "reason") || null;

    rows.push({
      id: deterministicId([
        event_date,
        msku ?? "",
        event_type ?? "",
        reference_id ?? "",
        quantity,
      ]),
      event_date,
      msku,
      asin,
      event_type,
      reference_id,
      quantity: Number.isFinite(quantity) ? quantity : 0,
      fulfillment_center,
      disposition,
      reason,
    });
  }

  return { kind: "inventory-ledger", rows };
}
