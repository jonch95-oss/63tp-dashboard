import { describe, it, expect } from "vitest";
import { parseInventoryLedger } from "./inventory-ledger";

// MM/DD/YYYY dates (specified explicitly, never auto-detected).
const SAMPLE = [
  "Date,FNSKU,ASIN,MSKU,Title,Event Type,Reference ID,Quantity,Fulfillment Center,Disposition,Reason,Country",
  "03/12/2024,X001,B0AAA,Anteage,Serum,Receipts,FBA123,48,PHX7,SELLABLE,Receipt,US",
  "03/15/2024,X001,B0AAA,Anteage,Serum,Adjustments,ADJ1,-3,PHX7,SELLABLE,M,US",
  "03/20/2024,X002,B0BBB,FranklyPet,Treats,CustomerReturns,RET9,1,LAX9,SELLABLE,C,US",
].join("\n");

describe("parseInventoryLedger", () => {
  it("parses MM/DD/YYYY into YYYY-MM-DD and keeps sign on quantity", () => {
    const r = parseInventoryLedger(SAMPLE);
    expect(r.rows).toHaveLength(3);
    expect(r.rows[0]?.event_date).toBe("2024-03-12");
    expect(r.rows[0]?.event_type).toBe("Receipts");
    expect(r.rows[0]?.quantity).toBe(48);
    expect(r.rows[1]?.quantity).toBe(-3);
    expect(r.rows[1]?.event_type).toBe("Adjustments");
  });

  it("is deterministic / idempotent", () => {
    const a = parseInventoryLedger(SAMPLE);
    const b = parseInventoryLedger(SAMPLE);
    expect(a.rows.map((x) => x.id)).toEqual(b.rows.map((x) => x.id));
    expect(new Set(a.rows.map((x) => x.id)).size).toBe(a.rows.length);
  });
});
