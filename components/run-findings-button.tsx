"use client";

import { useState } from "react";

export function RunFindingsButton() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string>("");

  async function run() {
    setBusy(true);
    setResult("");
    try {
      const res = await fetch("/api/findings/run", { method: "POST" });
      const json = await res.json();
      setResult(JSON.stringify(json, null, 2));
    } catch (err) {
      setResult(String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        onClick={run}
        disabled={busy}
        className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-50"
      >
        {busy ? "Running…" : "Re-run findings engine"}
      </button>
      {result ? (
        <pre className="whitespace-pre-wrap rounded bg-muted p-2 text-xs">{result}</pre>
      ) : null}
    </div>
  );
}
