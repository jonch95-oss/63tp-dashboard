import { auditLog } from "@/db/schema";
import type { getDb } from "@/db/client";

type DbOrTx = ReturnType<typeof getDb>;

export interface AuditEntry {
  table_name: string;
  record_id: string;
  action: "insert" | "update" | "delete" | "state_transition";
  field_name?: string | null;
  old_value?: string | null;
  new_value?: string | null;
  source?: string | null;
  source_ref?: string | null;
  changed_by?: string | null;
}

/**
 * Append audit rows. Every financial insert/update should call this. Batched
 * insert; no-op on empty input. Failures here are loud — an audit write failing
 * is a real problem, not something to swallow.
 */
export async function writeAudit(
  db: DbOrTx,
  entries: AuditEntry[],
): Promise<void> {
  if (entries.length === 0) return;
  await db.insert(auditLog).values(
    entries.map((e) => ({
      table_name: e.table_name,
      record_id: e.record_id,
      action: e.action,
      field_name: e.field_name ?? null,
      old_value: e.old_value ?? null,
      new_value: e.new_value ?? null,
      source: e.source ?? null,
      source_ref: e.source_ref ?? null,
      changed_by: e.changed_by ?? null,
    })),
  );
}
