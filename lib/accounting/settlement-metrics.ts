/**
 * Pure settlement P&L aggregation. Takes settlement transaction rows (as stored:
 * deductions already NEGATIVE) and produces the canonical money line items from
 * the brief. Everything is a SUM — we never reconstruct a net via `gross - fee`.
 *
 * This module is deliberately DB-free so it can be unit-tested directly and
 * reused by both the metrics layer and the findings engine.
 */

export interface SettlementTxLike {
  transaction_type: string | null;
  amount_description: string | null;
  amount_cents: number;
  quantity: number | null;
  msku?: string | null;
}

export interface SettlementMetrics {
  gross_sales_cents: number; // Order Principal (positive)
  refund_revenue_cents: number; // Refund Principal (negative)
  net_sales_cents: number; // gross + refund
  fba_fee_cents: number; // Order FBAPerUnitFulfillmentFee (negative)
  commission_cents: number; // Order Commission (negative)
  commission_returned_cents: number; // Refund Commission (positive)
  refund_admin_cents: number; // Refund RefundCommission (negative)
  net_commission_cents: number; // commission + returned + admin
  other_fees_cents: number; // everything else (negative or positive as reported)
  units_sold_gross: number; // Order Principal quantity
  units_refunded: number; // Refund Principal quantity (positive count)
  units_sold_net: number; // gross - refunded
  /** Sum of every amount_cents — should equal the period deposit. */
  total_cents: number;
}

function norm(s: string | null | undefined): string {
  return (s ?? "").toLowerCase().replace(/[\s_\-]+/g, "");
}

/** True when amount_description is the order/refund Principal line. */
function isPrincipal(desc: string | null): boolean {
  return norm(desc) === "principal";
}
function isFbaFee(desc: string | null): boolean {
  // "FBAPerUnitFulfillmentFee"
  return norm(desc) === "fbaperunitfulfillmentfee";
}
function isCommission(desc: string | null): boolean {
  return norm(desc) === "commission";
}
function isRefundCommission(desc: string | null): boolean {
  // Amazon's refund admin fee line is "RefundCommission".
  return norm(desc) === "refundcommission";
}

export function aggregateSettlement(
  txs: SettlementTxLike[],
): SettlementMetrics {
  const m: SettlementMetrics = {
    gross_sales_cents: 0,
    refund_revenue_cents: 0,
    net_sales_cents: 0,
    fba_fee_cents: 0,
    commission_cents: 0,
    commission_returned_cents: 0,
    refund_admin_cents: 0,
    net_commission_cents: 0,
    other_fees_cents: 0,
    units_sold_gross: 0,
    units_refunded: 0,
    units_sold_net: 0,
    total_cents: 0,
  };

  for (const tx of txs) {
    const type = norm(tx.transaction_type);
    const amt = tx.amount_cents ?? 0;
    const qty = tx.quantity ?? 0;
    m.total_cents += amt;

    const isOrder = type === "order";
    const isRefund = type === "refund";

    if (isOrder && isPrincipal(tx.amount_description)) {
      m.gross_sales_cents += amt;
      m.units_sold_gross += qty;
    } else if (isRefund && isPrincipal(tx.amount_description)) {
      m.refund_revenue_cents += amt; // negative
      // quantity on refunds may be reported negative or positive; count magnitude
      m.units_refunded += Math.abs(qty);
    } else if (isOrder && isFbaFee(tx.amount_description)) {
      m.fba_fee_cents += amt; // negative
    } else if (isOrder && isCommission(tx.amount_description)) {
      m.commission_cents += amt; // negative
    } else if (isRefund && isCommission(tx.amount_description)) {
      m.commission_returned_cents += amt; // positive — referral fee returned
    } else if (isRefund && isRefundCommission(tx.amount_description)) {
      m.refund_admin_cents += amt; // negative — admin fee for processing refund
    } else {
      m.other_fees_cents += amt;
    }
  }

  m.net_sales_cents = m.gross_sales_cents + m.refund_revenue_cents;
  m.net_commission_cents =
    m.commission_cents + m.commission_returned_cents + m.refund_admin_cents;
  m.units_sold_net = m.units_sold_gross - m.units_refunded;

  return m;
}

/** Aggregate per-MSKU. Returns a map keyed by msku ("" for null). */
export function aggregateSettlementByMsku(
  txs: SettlementTxLike[],
): Map<string, SettlementMetrics> {
  const groups = new Map<string, SettlementTxLike[]>();
  for (const tx of txs) {
    const key = tx.msku ?? "";
    const arr = groups.get(key);
    if (arr) arr.push(tx);
    else groups.set(key, [tx]);
  }
  const out = new Map<string, SettlementMetrics>();
  for (const [key, group] of groups) {
    out.set(key, aggregateSettlement(group));
  }
  return out;
}
