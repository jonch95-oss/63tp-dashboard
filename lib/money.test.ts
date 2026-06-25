import { describe, it, expect } from "vitest";
import { toCents, formatCents, sumCents } from "./money";

describe("toCents", () => {
  it("rounds to integer cents (no float drift)", () => {
    expect(toCents("4108.799999")).toBe(410880);
    expect(toCents("12.34")).toBe(1234);
    expect(toCents(12.34)).toBe(1234);
    // The classic float bug: 4108.7999... * 100 = 410879.9999 -> must round.
    expect(toCents("4108.80")).toBe(410880);
  });

  it("handles negatives, parens, currency symbols and separators", () => {
    expect(toCents("-12.34")).toBe(-1234);
    expect(toCents("(12.34)")).toBe(-1234);
    expect(toCents("$1,234.56")).toBe(123456);
    // EUR symbol and thousands separators are stripped; decimal point kept.
    expect(toCents("€1,000.50")).toBe(100050);
  });

  it("treats empty / junk as zero", () => {
    expect(toCents("")).toBe(0);
    expect(toCents("  ")).toBe(0);
    expect(toCents("N/A")).toBe(0);
    expect(toCents(null)).toBe(0);
    expect(toCents(undefined)).toBe(0);
  });
});

describe("sumCents / formatCents", () => {
  it("sums with negatives (deductions) cleanly", () => {
    // gross 100.00, fee -15.00, commission -8.00 => 77.00
    expect(sumCents([10000, -1500, -800])).toBe(7700);
  });
  it("formats negative as -$", () => {
    expect(formatCents(-1500)).toBe("-$15.00");
    expect(formatCents(123456)).toBe("$1,234.56");
  });
});
