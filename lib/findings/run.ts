import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { findings } from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { rules } from "./rules";
import type { FindingCandidate } from "./types";

export interface RunFindingsResult {
  created: number;
  skippedExisting: number;
  byRule: Record<string, number>;
  errors: string[];
}

function dedupeKeyOf(c: FindingCandidate): string {
  return c.dedupeKey ?? `${c.finding_type}:${c.msku ?? ""}`;
}

/**
 * Run every rule and persist NEW findings. A candidate is skipped if an OPEN or
 * ACKNOWLEDGED finding with the same dedupe key already exists — so running
 * after every ingest is safe and won't spam duplicates. Resolved/dismissed
 * findings can legitimately reopen.
 */
export async function runFindings(): Promise<RunFindingsResult> {
  const db = getDb();
  const result: RunFindingsResult = {
    created: 0,
    skippedExisting: 0,
    byRule: {},
    errors: [],
  };

  // Gather all candidates first (one rule failing shouldn't abort the rest).
  const candidates: FindingCandidate[] = [];
  for (const rule of rules) {
    try {
      const found = await rule.detect();
      result.byRule[rule.name] = found.length;
      candidates.push(...found);
    } catch (err) {
      result.errors.push(
        `Rule ${rule.name} failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  if (candidates.length === 0) return result;

  // Load existing open/acknowledged findings to dedupe against.
  const types = Array.from(new Set(candidates.map((c) => c.finding_type)));
  const existing = await db
    .select()
    .from(findings)
    .where(
      and(
        inArray(findings.finding_type, types),
        inArray(findings.status, ["open", "acknowledged"]),
      ),
    );
  const existingKeys = new Set(
    existing.map((e) => {
      const ctx = (e.context_json ?? {}) as Record<string, unknown>;
      const explicit = ctx.__dedupeKey as string | undefined;
      return explicit ?? `${e.finding_type}:${e.msku ?? ""}`;
    }),
  );

  for (const c of candidates) {
    const key = dedupeKeyOf(c);
    if (existingKeys.has(key)) {
      result.skippedExisting += 1;
      continue;
    }
    existingKeys.add(key); // avoid dupes within this same run
    const [inserted] = await db
      .insert(findings)
      .values({
        finding_type: c.finding_type,
        severity: c.severity,
        msku: c.msku,
        message: c.message,
        context_json: { ...c.context_json, __dedupeKey: key },
        status: "open",
      })
      .returning({ id: findings.id });
    result.created += 1;
    if (inserted) {
      await writeAudit(db, [
        {
          table_name: "findings",
          record_id: String(inserted.id),
          action: "insert",
          field_name: "status",
          new_value: "open",
          source: "findings-engine",
          source_ref: c.finding_type,
        },
      ]);
    }
  }

  return result;
}
