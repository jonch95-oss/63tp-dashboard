import { describe, it, expect } from "vitest";
import {
  aggregateSettlement,
  aggregateSettlementByMsku,
  type SettlementTxLike,
} from "./settlement-metrics";

// Sign convention: deductions are stored NEGATIVE; subtotals are SUMs.
function tx(
  transaction_type: string,
  amount_description: string,
  amount_cents: number,
  quantity = 0,
  msku: string | null = null,
): SettlementTxLike {
  return { transaction_type, amount_description, amount_cents, quantity, msku };
}

describe("aggregateSettlement", () => {
  it("computes the canonical money line items via SUM", () => {
    const txs: SettlementTxLike[] = [
      tx("Order", "Principal", 10000, 5, "A"),
      tx("Order", "Principal", 2000, 1, "A"),
      tx("Order", "FBAPerUnitFulfillmentFee", -1500, 0, "A"),
      tx("Order", "Commission", -1800, 0, "A"),
      tx("Refund", "Principal", -2000, 1, "A"),
      tx("Refund", "Commission", 300, 0, "A"), // referral fee returned (positive)
      tx("Refund", "RefundCommission", -100, 0, "A"), // refund admin (negative)
    ];
    const m = aggregateSettlement(txs);

    expect(m.gross_sales_cents).toBe(12000);
    expect(m.refund_revenue_cents).toBe(-2000);
    expect(m.net_sales_cents).toBe(10000);
    expect(m.fba_fee_cents).toBe(-1500);
    expect(m.commission_cents).toBe(-1800);
    expect(m.commission_returned_cents).toBe(300);
    expect(m.refund_admin_cents).toBe(-100);
    // net commission = -1800 + 300 + (-100) = -1600 (three line items summed)
    expect(m.net_commission_cents).toBe(-1600);
    expect(m.units_sold_gross).toBe(6);
    expect(m.units_refunded).toBe(1);
    expect(m.units_sold_net).toBe(5);
  });

  it("groups by MSKU independently", () => {
    const txs = [
      tx("Order", "Principal", 1000, 1, "A"),
      tx("Order", "Principal", 5000, 2, "B"),
      tx("Refund", "Principal", -1000, 1, "B"),
    ];
    const byMsku = aggregateSettlementByMsku(txs);
    expect(byMsku.get("A")?.net_sales_cents).toBe(1000);
    expect(byMsku.get("B")?.net_sales_cents).toBe(4000);
    expect(byMsku.get("B")?.units_sold_net).toBe(1);
  });

  it("total_cents equals the sum of every line (= period deposit)", () => {
    const txs = [
      tx("Order", "Principal", 12000, 6),
      tx("Order", "FBAPerUnitFulfillmentFee", -1500),
      tx("Order", "Commission", -1800),
      tx("ServiceFee", "Subscription", -3999),
    ];
    const m = aggregateSettlement(txs);
    expect(m.total_cents).toBe(12000 - 1500 - 1800 - 3999);
    expect(m.other_fees_cents).toBe(-3999);
  });
});
