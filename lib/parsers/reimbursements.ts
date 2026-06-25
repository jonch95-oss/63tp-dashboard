import { parseDelimited } from "./delimited";
import { toCents } from "../money";
import { deterministicId } from "../hash";
import { parseDateYMD } from "../dates";
import {
  headerAccessor,
  type ParsedReimbursementRow,
  type ReimbursementsParseResult,
} from "./types";

/**
 * Parse the Amazon Reimbursements report CSV. Dates are YYYY-MM-DD. Headers are
 * "quirky" (e.g. amount-per-unit, amount-total, quantity-reimbursed-cash,
 * quantity-reimbursed-inventory, reimbursement-id, case-id) — matched
 * case/space-insensitively.
 *
 * The amount is a reimbursement to us, stored POSITIVE (it is income, not a
 * deduction). reimbursement_id is the natural primary key; when a report omits
 * it we fall back to a deterministic hash so ingest stays idempotent.
 */
export function parseReimbursements(text: string): ReimbursementsParseResult {
  const records = parseDelimited(text, { delimiter: "," });
  const rows: ParsedReimbursementRow[] = [];

  records.forEach((rec, index) => {
    const get = headerAccessor(rec);
    const approval_date = parseDateYMD(
      get("approval-date", "approvaldate", "date"),
    );
    const case_id = get("case-id", "caseid") || null;
    const order_id = get("order-id", "orderid", "amazon-order-id") || null;
    const reason = get("reason") || null;
    const msku = get("sku", "seller-sku", "msku", "merchant-sku") || null;
    const asin = get("asin") || null;

    // Reimbursement amount: prefer an explicit total, else per-unit * quantity.
    const amountTotalRaw = get("amount-total", "amounttotal", "amount");
    const amountPerUnitRaw = get("amount-per-unit", "amountperunit");

    const quantity_reimbursed_cash = parseInt(
      get("quantity-reimbursed-cash", "quantityreimbursedcash") || "0",
      10,
    );
    const quantity_reimbursed_inventory = parseInt(
      get(
        "quantity-reimbursed-inventory",
        "quantityreimbursedinventory",
      ) || "0",
      10,
    );

    let amount_cents: number;
    if (amountTotalRaw) {
      amount_cents = toCents(amountTotalRaw);
    } else if (amountPerUnitRaw) {
      const qty = quantity_reimbursed_cash || 1;
      amount_cents = toCents(amountPerUnitRaw) * qty;
    } else {
      amount_cents = 0;
    }

    const reimbursement_id =
      get("reimbursement-id", "reimbursementid") ||
      deterministicId([
        approval_date ?? "",
        case_id ?? "",
        order_id ?? "",
        msku ?? "",
        amount_cents,
        index,
      ]);

    rows.push({
      reimbursement_id,
      approval_date,
      case_id,
      order_id,
      reason,
      msku,
      asin,
      amount_cents,
      quantity_reimbursed_cash: Number.isFinite(quantity_reimbursed_cash)
        ? quantity_reimbursed_cash
        : 0,
      quantity_reimbursed_inventory: Number.isFinite(
        quantity_reimbursed_inventory,
      )
        ? quantity_reimbursed_inventory
        : 0,
    });
  });

  return { kind: "reimbursements", rows };
}
