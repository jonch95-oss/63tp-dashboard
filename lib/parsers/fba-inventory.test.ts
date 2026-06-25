import { describe, it, expect } from "vitest";
import { parseFbaInventory } from "./fba-inventory";

const SAMPLE = [
  "seller-sku,fulfillment-channel-sku,asin,condition-type,Warehouse-Condition-code,Quantity Available",
  "Anteage,X001,B0AAA,New,SELLABLE,42",
  "FranklyPet,X002,B0BBB,New,SELLABLE,7",
  "REF,X003,B0CCC,UsedGood,DEFECTIVE,3",
].join("\n");

describe("parseFbaInventory", () => {
  it("parses a snapshot with the supplied snapshot date", () => {
    const r = parseFbaInventory(SAMPLE, "2024-03-31");
    expect(r.snapshot_date).toBe("2024-03-31");
    expect(r.rows).toHaveLength(3);
    expect(r.rows[0]).toMatchObject({
      msku: "Anteage",
      asin: "B0AAA",
      condition_type: "New",
      quantity: 42,
    });
    expect(r.rows[2]?.condition_type).toBe("UsedGood");
    expect(r.rows[2]?.quantity).toBe(3);
  });
});
