/**
 * Shared parser contracts. Parsers are PURE functions: they take raw file text
 * (already downloaded from Vercel Blob) and return structured data ready for the
 * ingest layer. They never touch the database.
 *
 * Design note: the brief shows `parseX(blobUrl)`. We split that into
 *   - `parseX(text: string)`     — pure, unit-testable against sample files
 *   - `fetchText(blobUrl)`       — thin IO wrapper used by routes
 * so tests run with no network. Routes call fetchText then parseX.
 */

export interface ParsedSettlementTransaction {
  id: string;
  settlement_id: string;
  posted_date: Date;
  transaction_type: string | null;
  amount_type: string | null;
  amount_description: string | null;
  msku: string | null;
  order_id: string | null;
  amount_cents: number;
  quantity: number;
}

export interface ParsedSettlementHeader {
  settlement_id: string;
  start_date: string | null;
  end_date: string | null;
  deposit_date: string | null;
  deposit_amount_cents: number | null;
}

export interface SettlementParseResult {
  kind: "settlement";
  header: ParsedSettlementHeader;
  transactions: ParsedSettlementTransaction[];
}

export interface ParsedInventoryLedgerRow {
  id: string;
  event_date: string;
  msku: string | null;
  asin: string | null;
  event_type: string | null;
  reference_id: string | null;
  quantity: number;
  fulfillment_center: string | null;
  disposition: string | null;
  reason: string | null;
}

export interface InventoryLedgerParseResult {
  kind: "inventory-ledger";
  rows: ParsedInventoryLedgerRow[];
}

export interface ParsedFbaInventoryRow {
  snapshot_date: string;
  msku: string | null;
  asin: string | null;
  condition_type: string | null;
  quantity: number;
}

export interface FbaInventoryParseResult {
  kind: "fba-inventory";
  snapshot_date: string;
  rows: ParsedFbaInventoryRow[];
}

export interface ParsedReimbursementRow {
  reimbursement_id: string;
  approval_date: string | null;
  case_id: string | null;
  order_id: string | null;
  reason: string | null;
  msku: string | null;
  asin: string | null;
  amount_cents: number;
  quantity_reimbursed_cash: number;
  quantity_reimbursed_inventory: number;
}

export interface ReimbursementsParseResult {
  kind: "reimbursements";
  rows: ParsedReimbursementRow[];
}

export type ParseResult =
  | SettlementParseResult
  | InventoryLedgerParseResult
  | FbaInventoryParseResult
  | ReimbursementsParseResult;

/** Thin IO wrapper: download a Blob (or any URL) as text. */
export async function fetchText(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
  }
  return res.text();
}

/**
 * Case/space-insensitive header lookup helper. Amazon reports have "quirky
 * headers" (mixed case, spaces vs hyphens). Build a normalized accessor.
 */
export function headerAccessor(row: Record<string, string>) {
  const map = new Map<string, string>();
  for (const key of Object.keys(row)) {
    map.set(normalizeKey(key), key);
  }
  return (...candidates: string[]): string => {
    for (const c of candidates) {
      const realKey = map.get(normalizeKey(c));
      if (realKey !== undefined) {
        const v = row[realKey];
        if (v !== undefined) return v;
      }
    }
    return "";
  };
}

export function normalizeKey(key: string): string {
  return key
    .toLowerCase()
    .replace(/[\s_\-]+/g, "")
    .trim();
}
