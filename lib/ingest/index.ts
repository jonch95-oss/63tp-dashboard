import { parseSettlement } from "@/lib/parsers/settlement";
import { parseInventoryLedger } from "@/lib/parsers/inventory-ledger";
import { parseFbaInventory } from "@/lib/parsers/fba-inventory";
import { parseReimbursements } from "@/lib/parsers/reimbursements";
import { ingestSettlement } from "./settlement";
import { ingestInventoryLedger } from "./inventory-ledger";
import { ingestFbaInventory } from "./fba-inventory";
import { ingestReimbursements } from "./reimbursements";
import { runFindings } from "@/lib/findings/run";
import type { IngestResult } from "./types";
import type { UploadFileType } from "@/db/schema";

export type ParsingFileType =
  | "settlement"
  | "inventory-ledger"
  | "fba-inventory"
  | "reimbursements";

export interface ProcessOptions {
  rawFileUrl?: string | null;
  sourceRef?: string | null;
  /** snapshot date for fba-inventory (file has no date column). */
  snapshotDate?: string;
  /** Run the findings engine after a successful ingest (default true). */
  runFindingsAfter?: boolean;
}

/**
 * Parse raw file text and ingest it idempotently, then run the findings engine.
 * Pure parsing + DB ingest are kept separate; this orchestrates them for the
 * upload routes. Throws on parse/ingest failure so the route can mark the
 * upload record as errored.
 */
export async function processFile(
  fileType: ParsingFileType,
  text: string,
  opts: ProcessOptions = {},
): Promise<IngestResult> {
  let result: IngestResult;
  switch (fileType) {
    case "settlement":
      result = await ingestSettlement(parseSettlement(text), {
        rawFileUrl: opts.rawFileUrl,
        sourceRef: opts.sourceRef,
      });
      break;
    case "inventory-ledger":
      result = await ingestInventoryLedger(parseInventoryLedger(text), {
        sourceRef: opts.sourceRef,
      });
      break;
    case "fba-inventory":
      result = await ingestFbaInventory(
        parseFbaInventory(text, opts.snapshotDate),
        { sourceRef: opts.sourceRef },
      );
      break;
    case "reimbursements":
      result = await ingestReimbursements(parseReimbursements(text), {
        sourceRef: opts.sourceRef,
      });
      break;
    default:
      throw new Error(`Unsupported parsing file type: ${fileType satisfies never}`);
  }

  if (opts.runFindingsAfter !== false) {
    try {
      const findingsResult = await runFindings();
      result.summary = {
        ...result.summary,
        findings_created: findingsResult.created,
      };
    } catch (err) {
      result.errors.push(
        `Findings engine failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
  return result;
}

export const PARSING_TYPES: ParsingFileType[] = [
  "settlement",
  "inventory-ledger",
  "fba-inventory",
  "reimbursements",
];

export function isParsingType(t: UploadFileType): t is ParsingFileType {
  return (PARSING_TYPES as string[]).includes(t);
}
