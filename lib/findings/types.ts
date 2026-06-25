import type { FindingSeverity } from "@/db/schema";

export interface FindingCandidate {
  finding_type: string;
  severity: FindingSeverity;
  msku: string | null;
  message: string;
  context_json: Record<string, unknown>;
  /**
   * Stable key used to dedupe against existing OPEN findings so re-running the
   * engine after every ingest does not pile up duplicates. Defaults to
   * `${finding_type}:${msku}` in the runner if not set.
   */
  dedupeKey?: string;
}

export interface FindingRule {
  name: string;
  detect: () => Promise<FindingCandidate[]>;
}
