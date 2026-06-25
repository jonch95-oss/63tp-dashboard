"use client";

import { useState } from "react";

interface UploadTarget {
  type: string;
  endpoint: string;
  label: string;
  accept: string;
  note?: string;
}

const TARGETS: UploadTarget[] = [
  { type: "settlement", endpoint: "/api/upload/settlement", label: "Settlement (TSV)", accept: ".tsv,.txt,text/tab-separated-values" },
  { type: "inventory-ledger", endpoint: "/api/upload/inventory-ledger", label: "Inventory Ledger (CSV)", accept: ".csv" },
  { type: "fba-inventory", endpoint: "/api/upload/fba-inventory", label: "FBA Inventory (CSV)", accept: ".csv" },
  { type: "reimbursements", endpoint: "/api/upload/reimbursements", label: "Reimbursements (CSV)", accept: ".csv" },
  { type: "po-invoice", endpoint: "/api/upload/po-invoice", label: "PO / Vendor Invoice (PDF)", accept: ".pdf", note: "Phase 1: stored for manual entry." },
  { type: "melio", endpoint: "/api/upload/melio", label: "Melio payments (CSV)", accept: ".csv", note: "Phase 1: stored; parsed in Phase 3." },
];

function UploadCard({ target }: { target: UploadTarget }) {
  const [status, setStatus] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string>("");

  async function submit(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    setStatus("Uploading…");
    setResult("");
    const fd = new FormData();
    for (const f of Array.from(files)) fd.append("files", f);
    if (target.type === "fba-inventory") {
      fd.append("snapshot_date", new Date().toISOString().slice(0, 10));
    }
    try {
      const res = await fetch(target.endpoint, { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        setStatus("Error");
        setResult(JSON.stringify(json.errors ?? json, null, 2));
      } else {
        setStatus("Done");
        const summary = (json.outcomes ?? [])
          .map((o: { filename: string; parseStatus: string; inserted?: number; skipped?: number }) =>
            `${o.filename}: ${o.parseStatus} (inserted ${o.inserted ?? 0}, skipped ${o.skipped ?? 0})`,
          )
          .join("\n");
        setResult(summary + (json.errors?.length ? `\nErrors: ${json.errors.join("; ")}` : ""));
      }
    } catch (err) {
      setStatus("Error");
      setResult(String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="rounded-lg border border-dashed border-border p-4"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void submit(e.dataTransfer.files);
      }}
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">{target.label}</h3>
        {status ? <span className="text-xs text-muted-foreground">{status}</span> : null}
      </div>
      {target.note ? <p className="text-xs text-muted-foreground mt-1">{target.note}</p> : null}
      <label className="mt-3 block text-xs text-muted-foreground">
        Drag &amp; drop here, or
        <input
          type="file"
          multiple
          accept={target.accept}
          disabled={busy}
          className="block mt-1 text-sm"
          onChange={(e) => void submit(e.target.files)}
        />
      </label>
      {result ? (
        <pre className="mt-3 whitespace-pre-wrap rounded bg-muted p-2 text-xs">{result}</pre>
      ) : null}
    </div>
  );
}

export function UploadForms() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {TARGETS.map((t) => (
        <UploadCard key={t.type} target={t} />
      ))}
    </div>
  );
}
