import { getDb } from "@/db/client";
import { reimbursements } from "@/db/schema";
import { writeAudit, type AuditEntry } from "@/lib/audit";
import type { ReimbursementsParseResult } from "@/lib/parsers/types";
import { chunk, emptyResult, INSERT_CHUNK, type IngestResult } from "./types";

/**
 * Idempotent reimbursements ingest. reimbursement_id is the primary key, so
 * re-upload is a no-op. Reimbursements are financial (income), so we audit each
 * newly inserted row.
 */
export async function ingestReimbursements(
  parsed: ReimbursementsParseResult,
  opts: { sourceRef?: string | null } = {},
): Promise<IngestResult> {
  const db = getDb();
  const result = emptyResult();
  const auditEntries: AuditEntry[] = [];

  for (const part of chunk(parsed.rows, INSERT_CHUNK)) {
    const inserted = await db
      .insert(reimbursements)
      .values(part)
      .onConflictDoNothing({ target: reimbursements.reimbursement_id })
      .returning({ id: reimbursements.reimbursement_id });
    result.inserted += inserted.length;
    for (const row of inserted) {
      const r = part.find((p) => p.reimbursement_id === row.id);
      auditEntries.push({
        table_name: "reimbursements",
        record_id: row.id,
        action: "insert",
        field_name: "amount_cents",
        new_value: r ? String(r.amount_cents) : null,
        source: "upload:reimbursements",
        source_ref: opts.sourceRef ?? null,
      });
    }
  }
  result.skipped = parsed.rows.length - result.inserted;

  for (const batch of chunk(auditEntries, INSERT_CHUNK)) {
    await writeAudit(db, batch);
  }

  result.summary = {
    rows_total: parsed.rows.length,
    rows_inserted: result.inserted,
  };
  return result;
}
