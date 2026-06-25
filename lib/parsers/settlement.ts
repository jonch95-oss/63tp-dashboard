import { parseDelimited } from "./delimited";
import { toCents } from "../money";
import { deterministicId } from "../hash";
import {
  parseSettlementDateTime,
  settlementDateOnly,
} from "../dates";
import {
  headerAccessor,
  type ParsedSettlementTransaction,
  type SettlementParseResult,
} from "./types";

/**
 * Parse an Amazon Settlement V2 flat file (tab-separated). The file has 30+
 * columns; we only read the ones below. Header names must match the Amazon
 * report exactly (case/space-insensitive via headerAccessor):
 *   settlement-id, settlement-start-date, settlement-end-date, deposit-date,
 *   total-amount, posted-date / posted-date-time, transaction-type, amount-type,
 *   amount-description, amount, quantity-purchased, sku, order-id, currency.
 *
 * The first data row of an Amazon settlement carries the settlement header
 * (settlement-id, dates, total deposit amount) with empty transaction fields.
 * Detail rows repeat the settlement-id and carry posted-date + amounts.
 *
 * Sign convention is preserved verbatim from Amazon: fees/refunds are NEGATIVE.
 * Deterministic transaction id = hash(settlement_id, row_index, posted_date,
 * order_id) so re-ingest is idempotent.
 */
export function parseSettlement(text: string): SettlementParseResult {
  const rows = parseDelimited(text, { delimiter: "\t" });

  let settlementId = "";
  let startDate: string | null = null;
  let endDate: string | null = null;
  let depositDate: string | null = null;
  let depositAmountCents: number | null = null;

  const transactions: ParsedSettlementTransaction[] = [];

  rows.forEach((row, index) => {
    const get = headerAccessor(row);
    const rowSettlementId = get("settlement-id", "settlementid");
    if (rowSettlementId && !settlementId) {
      settlementId = rowSettlementId;
    }

    const txType = get("transaction-type") || null;
    const amountType = get("amount-type") || null;
    const amountDescription = get("amount-description") || null;
    const rawAmount = get("amount");
    const postedRaw =
      get("posted-date-time", "posted-date", "posteddate") || "";

    // Header/summary row: has settlement dates + total-amount but no posted
    // transaction line. Capture deposit info, do not emit a transaction.
    const startRaw = get("settlement-start-date", "settlementstartdate");
    const endRaw = get("settlement-end-date", "settlementenddate");
    const depositRaw = get("deposit-date", "depositdate");
    if (startRaw) startDate = settlementDateOnly(startRaw) ?? startDate;
    if (endRaw) endDate = settlementDateOnly(endRaw) ?? endDate;
    if (depositRaw) depositDate = settlementDateOnly(depositRaw) ?? depositDate;

    const isSummaryRow = !postedRaw && !txType && !amountDescription;
    if (isSummaryRow) {
      // total-amount on the summary row is the deposit amount for the period.
      const total = get("total-amount", "totalamount");
      if (total) depositAmountCents = toCents(total);
      return;
    }

    const postedDate = parseSettlementDateTime(postedRaw);
    if (!postedDate) {
      // A row with no parseable posted-date and no amount is noise; skip it.
      if (!rawAmount) return;
    }

    const orderId = get("order-id", "orderid") || null;
    const msku = get("sku", "msku") || null;
    const quantity = parseInt(get("quantity-purchased", "quantity") || "0", 10);

    const id = deterministicId([
      settlementId || rowSettlementId,
      index,
      postedRaw,
      orderId ?? "",
    ]);

    transactions.push({
      id,
      settlement_id: settlementId || rowSettlementId,
      posted_date: postedDate ?? new Date(0),
      transaction_type: txType,
      amount_type: amountType,
      amount_description: amountDescription,
      msku,
      order_id: orderId,
      amount_cents: toCents(rawAmount),
      quantity: Number.isFinite(quantity) ? quantity : 0,
    });
  });

  if (!settlementId) {
    throw new Error(
      "Settlement file has no settlement-id column or value. Is this the correct report (Settlement V2 flat file)?",
    );
  }

  return {
    kind: "settlement",
    header: {
      settlement_id: settlementId,
      start_date: startDate,
      end_date: endDate,
      deposit_date: depositDate,
      deposit_amount_cents: depositAmountCents,
    },
    transactions,
  };
}
