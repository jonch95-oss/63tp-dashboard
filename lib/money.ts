/**
 * Money handling. ALL money in this system is stored as INTEGER cents.
 * Never floats. This module is the single chokepoint for dollar<->cent
 * conversion so the float-rounding bug (e.g. 410879.9999) can never recur.
 */

/**
 * Convert a dollar string/number to integer cents.
 * ALWAYS Math.round(value * 100) — never bare `value * 100`.
 * Handles "$1,234.56", "(1,234.56)" accounting-negative, empty -> 0.
 */
export function toCents(input: string | number | null | undefined): number {
  if (input === null || input === undefined) return 0;
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return 0;
    return Math.round(input * 100);
  }
  let s = input.trim();
  if (s === "" || s === "-" || s.toLowerCase() === "n/a") return 0;

  // Accounting-style negative: (1,234.56) => -1234.56
  let negative = false;
  if (s.startsWith("(") && s.endsWith(")")) {
    negative = true;
    s = s.slice(1, -1);
  }
  // Strip currency symbols, thousands separators, spaces.
  s = s.replace(/[$€£,\s]/g, "");
  if (s.startsWith("-")) {
    negative = true;
    s = s.slice(1);
  }
  const value = parseFloat(s);
  if (!Number.isFinite(value)) return 0;
  const cents = Math.round(value * 100);
  return negative ? -cents : cents;
}

/** Format integer cents as a USD string for display, e.g. -1234 -> "-$12.34". */
export function formatCents(
  cents: number | null | undefined,
  currency = "USD",
): string {
  const v = (cents ?? 0) / 100;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(v);
}

/** Sum a list of cent values. Deductions are already negative, so SUM works. */
export function sumCents(values: Array<number | null | undefined>): number {
  return values.reduce<number>((acc, v) => acc + (v ?? 0), 0);
}
