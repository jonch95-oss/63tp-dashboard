import { getDb } from "@/db/client";
import { uploadedFiles, type UploadFileType } from "@/db/schema";
import { archiveRawFile } from "@/lib/blob";
import { processFile, isParsingType } from "@/lib/ingest";
import { eq } from "drizzle-orm";

export interface UploadOutcome {
  uploadId: number;
  filename: string;
  fileType: UploadFileType;
  parseStatus: string;
  blobUrl: string;
  inserted?: number;
  skipped?: number;
  errors?: string[];
  summary?: Record<string, unknown>;
}

/**
 * Core upload handler shared by all six routes:
 *   1. archive raw file to Vercel Blob (immutable)
 *   2. create uploaded_files row (parse_status pending/stub)
 *   3. for the 4 parseable types, parse + ingest inline + run findings
 *   4. for po-invoice / melio stubs, store only and mark 'stub'
 *   5. update the uploaded_files row with results
 *
 * Inline parsing is fine for Phase 1 file sizes (settlement ~5MB). A background
 * job can be swapped in later without changing the route contract.
 */
export async function handleUpload(
  fileType: UploadFileType,
  file: File,
  opts: { uploadedBy?: string | null; snapshotDate?: string } = {},
): Promise<UploadOutcome> {
  const db = getDb();
  const bytes = Buffer.from(await file.arrayBuffer());

  // 1. Archive raw file.
  const archived = await archiveRawFile(
    fileType,
    file.name || "upload",
    bytes,
    file.type || undefined,
  );

  // 2. Create the upload record.
  const stub = fileType === "po-invoice" || fileType === "melio";
  const [record] = await db
    .insert(uploadedFiles)
    .values({
      file_type: fileType,
      original_filename: file.name || null,
      blob_url: archived.url,
      uploaded_by: opts.uploadedBy ?? null,
      parse_status: stub ? "stub" : "pending",
    })
    .returning({ id: uploadedFiles.id });

  const uploadId = record!.id;

  const outcome: UploadOutcome = {
    uploadId,
    filename: file.name || "upload",
    fileType,
    parseStatus: stub ? "stub" : "pending",
    blobUrl: archived.url,
  };

  // 3 + 4. Stubs are stored only.
  if (stub) {
    await db
      .update(uploadedFiles)
      .set({ parsed_at: new Date(), parse_status: "stub" })
      .where(eq(uploadedFiles.id, uploadId));
    return outcome;
  }

  if (!isParsingType(fileType)) {
    throw new Error(`No parser for file type ${fileType}`);
  }

  // Parse + ingest inline.
  await db
    .update(uploadedFiles)
    .set({ parse_status: "parsing" })
    .where(eq(uploadedFiles.id, uploadId));

  try {
    const text = bytes.toString("utf-8");
    const result = await processFile(fileType, text, {
      rawFileUrl: archived.url,
      sourceRef: `upload:${uploadId}`,
      snapshotDate: opts.snapshotDate,
    });
    await db
      .update(uploadedFiles)
      .set({
        parsed_at: new Date(),
        parse_status: "parsed",
        rows_inserted: result.inserted,
        rows_skipped_duplicates: result.skipped,
        parse_error: result.errors.length ? result.errors.join("; ") : null,
      })
      .where(eq(uploadedFiles.id, uploadId));

    outcome.parseStatus = "parsed";
    outcome.inserted = result.inserted;
    outcome.skipped = result.skipped;
    outcome.errors = result.errors;
    outcome.summary = result.summary;
    return outcome;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // Fail loud: persist the error on the upload record and rethrow context.
    await db
      .update(uploadedFiles)
      .set({ parse_status: "error", parse_error: message, parsed_at: new Date() })
      .where(eq(uploadedFiles.id, uploadId));
    outcome.parseStatus = "error";
    outcome.errors = [message];
    return outcome;
  }
}
