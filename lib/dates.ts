/**
 * Date parsing. We store DATE columns as "YYYY-MM-DD" strings to avoid any
 * timezone drift (constructing a JS Date at local midnight and re-serializing
 * can shift the calendar day). Formats are specified explicitly per source —
 * never auto-detected.
 */

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Parse "MM/DD/YYYY" (Inventory Ledger) -> "YYYY-MM-DD". */
export function parseDateMDY(input: string | null | undefined): string | null {
  if (!input) return null;
  const s = input.trim();
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  const year = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Parse "YYYY-MM-DD" (Reimbursements). Accepts an optional time suffix. */
export function parseDateYMD(input: string | null | undefined): string | null {
  if (!input) return null;
  const s = input.trim();
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/**
 * Parse an Amazon settlement posted-date / date-time into a JS Date (timestamp
 * column). Amazon V2 flat files use formats like:
 *   "2024-03-12 14:05:22 UTC", "2024-03-12T14:05:22+00:00", "12.03.2024".
 * Returns null if unparseable.
 */
export function parseSettlementDateTime(
  input: string | null | undefined,
): Date | null {
  if (!input) return null;
  let s = input.trim();
  if (s === "") return null;
  // "YYYY-MM-DD HH:MM:SS UTC" -> ISO
  s = s.replace(/\s+UTC$/i, "Z").replace(" ", "T");
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) return d;
  // European dotted date "DD.MM.YYYY"
  const m = input.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (m) {
    const dd = Number(m[1]);
    const mm = Number(m[2]);
    const yyyy = Number(m[3]);
    const dotted = new Date(Date.UTC(yyyy, mm - 1, dd));
    if (!Number.isNaN(dotted.getTime())) return dotted;
  }
  return null;
}

/** Extract just the "YYYY-MM-DD" date part from a settlement date-time. */
export function settlementDateOnly(
  input: string | null | undefined,
): string | null {
  const d = parseSettlementDateTime(input);
  if (!d) return null;
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
