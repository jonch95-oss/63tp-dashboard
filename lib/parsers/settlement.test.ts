import { describe, it, expect } from "vitest";
import { parseSettlement } from "./settlement";

// Synthetic Amazon Settlement V2 flat file (tab-separated). Faithful to the
// documented column set; should be re-validated against the real ~5MB sample.
// Row 1 (after header) is the settlement summary row (dates + total-amount, no
// posted transaction). Subsequent rows are detail lines. Fees/refunds NEGATIVE.
const HEADER = [
  "settlement-id",
  "settlement-start-date",
  "settlement-end-date",
  "deposit-date",
  "total-amount",
  "currency",
  "transaction-type",
  "order-id",
  "sku",
  "quantity-purchased",
  "posted-date",
  "posted-date-time",
  "amount-type",
  "amount-description",
  "amount",
].join("\t");

function row(cols: Record<string, string>): string {
  return [
    cols["settlement-id"] ?? "",
    cols["settlement-start-date"] ?? "",
    cols["settlement-end-date"] ?? "",
    cols["deposit-date"] ?? "",
    cols["total-amount"] ?? "",
    cols["currency"] ?? "",
    cols["transaction-type"] ?? "",
    cols["order-id"] ?? "",
    cols["sku"] ?? "",
    cols["quantity-purchased"] ?? "",
    cols["posted-date"] ?? "",
    cols["posted-date-time"] ?? "",
    cols["amount-type"] ?? "",
    cols["amount-description"] ?? "",
    cols["amount"] ?? "",
  ].join("\t");
}

const SAMPLE = [
  HEADER,
  row({
    "settlement-id": "987654321",
    "settlement-start-date": "2024-02-15 00:00:00 UTC",
    "settlement-end-date": "2024-02-29 00:00:00 UTC",
    "deposit-date": "2024-03-02 00:00:00 UTC",
    "total-amount": "100.00",
    currency: "USD",
  }),
  row({
    "settlement-id": "987654321",
    "transaction-type": "Order",
    "order-id": "111-1",
    sku: "Anteage",
    "quantity-purchased": "2",
    "posted-date-time": "2024-02-16 10:00:00 UTC",
    "amount-type": "ItemPrice",
    "amount-description": "Principal",
    amount: "60.00",
  }),
  row({
    "settlement-id": "987654321",
    "transaction-type": "Order",
    "order-id": "111-1",
    sku: "Anteage",
    "posted-date-time": "2024-02-16 10:00:00 UTC",
    "amount-type": "ItemFees",
    "amount-description": "FBAPerUnitFulfillmentFee",
    amount: "-9.00",
  }),
  row({
    "settlement-id": "987654321",
    "transaction-type": "Refund",
    "order-id": "222-2",
    sku: "Anteage",
    "quantity-purchased": "1",
    "posted-date-time": "2024-02-18 12:00:00 UTC",
    "amount-type": "ItemPrice",
    "amount-description": "Principal",
    amount: "-30.00",
  }),
].join("\n");

describe("parseSettlement", () => {
  it("extracts the header and detail transactions", () => {
    const r = parseSettlement(SAMPLE);
    expect(r.header.settlement_id).toBe("987654321");
    expect(r.header.start_date).toBe("2024-02-15");
    expect(r.header.end_date).toBe("2024-02-29");
    expect(r.header.deposit_date).toBe("2024-03-02");
    expect(r.header.deposit_amount_cents).toBe(10000);
    // summary row is not emitted as a transaction
    expect(r.transactions).toHaveLength(3);
  });

  it("converts amounts to cents preserving sign", () => {
    const r = parseSettlement(SAMPLE);
    const principal = r.transactions.find(
      (t) => t.transaction_type === "Order" && t.amount_description === "Principal",
    );
    expect(principal?.amount_cents).toBe(6000);
    const fee = r.transactions.find(
      (t) => t.amount_description === "FBAPerUnitFulfillmentFee",
    );
    expect(fee?.amount_cents).toBe(-900);
    const refund = r.transactions.find(
      (t) => t.transaction_type === "Refund",
    );
    expect(refund?.amount_cents).toBe(-3000);
  });

  it("is deterministic / idempotent: same input yields identical ids", () => {
    const a = parseSettlement(SAMPLE);
    const b = parseSettlement(SAMPLE);
    expect(a.transactions.map((t) => t.id)).toEqual(b.transactions.map((t) => t.id));
    // ids are unique within the file
    const ids = new Set(a.transactions.map((t) => t.id));
    expect(ids.size).toBe(a.transactions.length);
  });

  it("throws on a file with no settlement-id", () => {
    expect(() => parseSettlement("a\tb\n1\t2")).toThrow();
  });
});
