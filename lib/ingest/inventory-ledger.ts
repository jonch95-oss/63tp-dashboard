import { getDb } from "@/db/client";
import { inventoryLedger } from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import type { InventoryLedgerParseResult } from "@/lib/parsers/types";
import { chunk, emptyResult, INSERT_CHUNK, type IngestResult } from "./types";

/**
 * Idempotent inventory-ledger ingest. Deterministic ids make re-upload a no-op.
 * Inventory movements are operational (quantity) data, so we write a single
 * summary audit row per upload rather than one per ledger line.
 */
export async function ingestInventoryLedger(
  parsed: InventoryLedgerParseResult,
  opts: { sourceRef?: string | null } = {},
): Promise<IngestResult> {
  const db = getDb();
  const result = emptyResult();

  for (const part of chunk(parsed.rows, INSERT_CHUNK)) {
    const inserted = await db
      .insert(inventoryLedger)
      .values(part)
      .onConflictDoNothing({ target: inventoryLedger.id })
      .returning({ id: inventoryLedger.id });
    result.inserted += inserted.length;
  }
  result.skipped = parsed.rows.length - result.inserted;

  if (result.inserted > 0) {
    await writeAudit(db, [
      {
        table_name: "inventory_ledger",
        record_id: opts.sourceRef ?? "inventory-ledger-upload",
        action: "insert",
        field_name: "rows_inserted",
        new_value: String(result.inserted),
        source: "upload:inventory-ledger",
        source_ref: opts.sourceRef ?? null,
      },
    ]);
  }

  result.summary = {
    rows_total: parsed.rows.length,
    rows_inserted: result.inserted,
  };
  return result;
}
