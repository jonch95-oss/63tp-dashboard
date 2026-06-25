import { put } from "@vercel/blob";

/**
 * Push a raw uploaded file to Vercel Blob, keeping it immutable for replay
 * (Phase 1 architecture: operational DB is derived; the raw archive is truth).
 * We namespace by file type and timestamp and disable overwrite so the archive
 * is append-only.
 */
export async function archiveRawFile(
  fileType: string,
  filename: string,
  data: Buffer | string,
  contentType?: string,
): Promise<{ url: string; pathname: string }> {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) {
    throw new Error(
      "BLOB_READ_WRITE_TOKEN is not set. Configure Vercel Blob to enable uploads.",
    );
  }
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const key = `${fileType}/${Date.now()}-${safeName}`;
  const blob = await put(key, data, {
    access: "public",
    token,
    contentType,
    addRandomSuffix: true,
  });
  return { url: blob.url, pathname: blob.pathname };
}
