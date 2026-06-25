import { createHash } from "node:crypto";

/**
 * Deterministic ID generation for idempotent ingestion. The same source row
 * always hashes to the same id, so re-uploading a file is a no-op (ON CONFLICT
 * DO NOTHING).
 */
export function deterministicId(
  parts: Array<string | number | null | undefined>,
): string {
  const normalized = parts.map((p) =>
    p === null || p === undefined ? "" : String(p),
  );
  // Join with the ASCII Unit Separator (0x1F), which cannot appear in any of our
  // source fields, so field boundaries are unambiguous (no collisions even when
  // an MSKU like "B0BX4P8BVB 50 units" contains spaces).
  return createHash("sha256").update(normalized.join("\x1f")).digest("hex");
}
