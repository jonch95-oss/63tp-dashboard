/**
 * Dependency-free RFC 4180-ish delimited file parser. Handles quoted fields,
 * embedded delimiters/newlines inside quotes, and doubled quote escaping.
 * Used for both CSV (",") and TSV ("\t", Amazon settlement flat files).
 *
 * Amazon reports sometimes carry a leading note/disclaimer line and/or a BOM;
 * callers can skip rows via `skipLeading`. Header detection is the caller's job.
 */
export type DelimitedRow = Record<string, string>;

export interface ParseDelimitedOptions {
  delimiter?: string;
  /** Number of raw lines to drop before the header row (default 0). */
  skipLeading?: number;
}

/** Split raw text into rows of string cells, honoring quotes. */
export function splitDelimited(
  text: string,
  delimiter: string,
): string[][] {
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;
  // Strip UTF-8 BOM if present.
  let i = 0;
  if (text.charCodeAt(0) === 0xfeff) i = 1;

  const pushField = () => {
    row.push(field);
    field = "";
  };
  const pushRow = () => {
    pushField();
    rows.push(row);
    row = [];
  };

  for (; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      pushField();
    } else if (ch === "\n") {
      pushRow();
    } else if (ch === "\r") {
      // handle CRLF and lone CR
      if (text[i + 1] === "\n") i++;
      pushRow();
    } else {
      field += ch;
    }
  }
  // Trailing field/row (file not ending in newline).
  if (field !== "" || row.length > 0) {
    pushRow();
  }
  return rows;
}

/**
 * Parse delimited text into an array of objects keyed by header. The first
 * non-skipped row is treated as the header. Trailing empty rows are dropped.
 */
export function parseDelimited(
  text: string,
  options: ParseDelimitedOptions = {},
): DelimitedRow[] {
  const delimiter = options.delimiter ?? ",";
  const skipLeading = options.skipLeading ?? 0;
  const cells = splitDelimited(text, delimiter);
  const rows = cells.slice(skipLeading);
  if (rows.length === 0) return [];
  const header = (rows[0] ?? []).map((h) => h.trim());
  const out: DelimitedRow[] = [];
  for (let r = 1; r < rows.length; r++) {
    const cellRow = rows[r] ?? [];
    // Skip fully empty rows.
    if (cellRow.length === 1 && cellRow[0]?.trim() === "") continue;
    if (cellRow.length === 0) continue;
    const obj: DelimitedRow = {};
    for (let c = 0; c < header.length; c++) {
      obj[header[c] ?? `col_${c}`] = (cellRow[c] ?? "").trim();
    }
    out.push(obj);
  }
  return out;
}
