import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { fbaInventorySnapshots } from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import type { FbaInventoryParseResult } from "@/lib/parsers/types";
import { chunk, emptyResult, INSERT_CHUNK, type IngestResult } from "./types";

/**
 * Idempotent FBA inventory snapshot ingest. Uniqueness is
 * (snapshot_date, msku, condition_type) — re-uploading the same day's snapshot
 * updates quantities in place rather than duplicating.
 */
export async function ingestFbaInventory(
  parsed: FbaInventoryParseResult,
  opts: { sourceRef?: string | null } = {},
): Promise<IngestResult> {
  const db = getDb();
  const result = emptyResult();

  for (const part of chunk(parsed.rows, INSERT_CHUNK)) {
    const inserted = await db
      .insert(fbaInventorySnapshots)
      .values(part)
      .onConflictDoUpdate({
        target: [
          fbaInventorySnapshots.snapshot_date,
          fbaInventorySnapshots.msku,
          fbaInventorySnapshots.condition_type,
        ],
        set: { quantity: sql`excluded.quantity` },
      })
      .returning({ id: fbaInventorySnapshots.id });
    result.inserted += inserted.length;
  }
  // With upsert, every row is written; "skipped" is not meaningful here.
  result.skipped = 0;

  if (result.inserted > 0) {
    await writeAudit(db, [
      {
        table_name: "fba_inventory_snapshots",
        record_id: parsed.snapshot_date,
        action: "insert",
        field_name: "rows_upserted",
        new_value: String(result.inserted),
        source: "upload:fba-inventory",
        source_ref: opts.sourceRef ?? null,
      },
    ]);
  }

  result.summary = {
    snapshot_date: parsed.snapshot_date,
    rows_total: parsed.rows.length,
    rows_upserted: result.inserted,
  };
  return result;
}
