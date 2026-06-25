import Link from "next/link";
import { desc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { uploadedFiles } from "@/db/schema";
import { safeQuery } from "@/lib/safe";
import { DbError, EmptyState } from "@/components/db-error";
import { Table, THead, TR, TH, TD } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

const statusVariant: Record<string, string> = {
  parsed: "resolved",
  stub: "info",
  pending: "acknowledged",
  parsing: "acknowledged",
  error: "open",
};

export default async function UploadsPage() {
  const res = await safeQuery(async () =>
    getDb().select().from(uploadedFiles).orderBy(desc(uploadedFiles.uploaded_at)).limit(200),
  );
  if (!res.ok) return <DbError error={res.error} />;
  const rows = res.data;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Uploads</h1>
        <Link href="/uploads/new" className="rounded-md bg-foreground text-background px-3 py-1.5 text-sm font-medium">
          New upload
        </Link>
      </div>
      {rows.length === 0 ? (
        <EmptyState message="No uploads yet." />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>When</TH>
              <TH>Type</TH>
              <TH>File</TH>
              <TH>Status</TH>
              <TH className="text-right">Inserted</TH>
              <TH className="text-right">Skipped</TH>
              <TH>Error</TH>
            </TR>
          </THead>
          <tbody>
            {rows.map((u) => (
              <TR key={u.id}>
                <TD>{u.uploaded_at ? new Date(u.uploaded_at).toISOString().slice(0, 16).replace("T", " ") : "—"}</TD>
                <TD>{u.file_type}</TD>
                <TD className="max-w-[220px] truncate">
                  <a href={u.blob_url} className="text-blue-600 underline" target="_blank" rel="noreferrer">
                    {u.original_filename ?? "file"}
                  </a>
                </TD>
                <TD><Badge variant={statusVariant[u.parse_status ?? "pending"] ?? "info"}>{u.parse_status}</Badge></TD>
                <TD className="text-right tabular-nums">{u.rows_inserted ?? "—"}</TD>
                <TD className="text-right tabular-nums">{u.rows_skipped_duplicates ?? "—"}</TD>
                <TD className="max-w-[200px] truncate text-red-600 text-xs">{u.parse_error ?? ""}</TD>
              </TR>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
