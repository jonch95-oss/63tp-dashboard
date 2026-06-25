import { UploadForms } from "@/components/upload-form";

export const dynamic = "force-dynamic";

export default function NewUploadPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Upload files</h1>
      <p className="text-sm text-muted-foreground">
        Each file is archived immutably to Vercel Blob, then parsed and ingested
        idempotently — re-uploading the same file is always safe. The four Amazon
        reports parse on upload; PDF invoices and Melio CSVs are stored for later
        phases.
      </p>
      <UploadForms />
    </div>
  );
}
