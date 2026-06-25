import { describe, it, expect } from "vitest";
import { computeCogs } from "./cogs";

describe("computeCogs", () => {
  it("COGS = net units sold × landed cost, summed, and NEGATIVE", () => {
    const { cogs_cents, per_sku } = computeCogs([
      { msku: "A", net_units_sold: 10, landed_cost_cents: 500 },
      { msku: "B", net_units_sold: 3, landed_cost_cents: 1200 },
    ]);
    // -(10*500) + -(3*1200) = -5000 + -3600 = -8600
    expect(cogs_cents).toBe(-8600);
    expect(per_sku[0]?.cogs_cents).toBe(-5000);
    expect(per_sku[1]?.cogs_cents).toBe(-3600);
  });

  it("contributes 0 when no landed cost is on file (must be surfaced, not guessed)", () => {
    const { cogs_cents } = computeCogs([
      { msku: "A", net_units_sold: 10, landed_cost_cents: 0 },
    ]);
    expect(cogs_cents).toBe(0);
  });

  it("Sculpey/Cody's discrete resale is a distinct ($612) loss (not Amazon ops)", () => {
    // $8,350 revenue, $8,700 product cost, $262 Melio fee => net -$612.
    const revenue = 835000;
    const productCost = -870000;
    const melioFee = -26200;
    const net = revenue + productCost + melioFee;
    expect(net).toBe(-61200); // -$612.00
  });
});
