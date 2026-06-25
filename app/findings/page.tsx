import { desc, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { findings, FINDING_SEVERITIES } from "@/db/schema";
import { safeQuery } from "@/lib/safe";
import { DbError, EmptyState } from "@/components/db-error";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { updateFindingStatus, createFinding } from "@/lib/actions/findings";

export const dynamic = "force-dynamic";

export default async function FindingsPage() {
  const res = await safeQuery(async () =>
    getDb().select().from(findings).orderBy(desc(findings.detected_at)).limit(500),
  );
  if (!res.ok) return <DbError error={res.error} />;
  const all = res.data;
  const open = all.filter((f) => f.status === "open" || f.status === "acknowledged");
  const closed = all.filter((f) => f.status === "resolved" || f.status === "dismissed");

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Findings</h1>

      <Card>
        <CardHeader>
          <CardTitle>Open ({open.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {open.length === 0 ? (
            <EmptyState message="No open findings. 🎉" />
          ) : (
            open.map((f) => (
              <div key={f.id} className="flex items-start justify-between gap-4 border-b border-border/60 pb-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge variant={f.severity}>{f.severity}</Badge>
                    <Badge variant={f.status ?? "open"}>{f.status}</Badge>
                    <span className="text-xs text-muted-foreground">{f.finding_type}</span>
                  </div>
                  <p className="text-sm">{f.message}</p>
                </div>
                <div className="flex gap-1 shrink-0">
                  <StatusButton id={f.id} status="acknowledged" label="Ack" />
                  <StatusButton id={f.id} status="resolved" label="Resolve" />
                  <StatusButton id={f.id} status="dismissed" label="Dismiss" />
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Create manual finding</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={createFinding} className="flex flex-wrap items-end gap-3 text-sm">
            <label className="flex flex-col gap-1">
              <span className="text-muted-foreground">Severity</span>
              <select name="severity" defaultValue="medium" className="rounded-md border border-border px-2 py-1.5">
                {FINDING_SEVERITIES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-muted-foreground">MSKU (optional)</span>
              <input name="msku" className="rounded-md border border-border px-2 py-1.5" />
            </label>
            <label className="flex flex-col gap-1 flex-1 min-w-[240px]">
              <span className="text-muted-foreground">Message</span>
              <input name="message" required className="rounded-md border border-border px-2 py-1.5" />
            </label>
            <button className="rounded-md bg-foreground text-background px-3 py-1.5 font-medium">Add</button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Resolved / dismissed ({closed.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {closed.length === 0 ? (
            <EmptyState message="None yet." />
          ) : (
            closed.map((f) => (
              <div key={f.id} className="flex items-center gap-2 text-sm text-muted-foreground">
                <Badge variant={f.status ?? "resolved"}>{f.status}</Badge>
                <span>{f.message}</span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function StatusButton({
  id,
  status,
  label,
}: {
  id: number;
  status: string;
  label: string;
}) {
  return (
    <form action={updateFindingStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button className="rounded-md border border-border px-2 py-1 text-xs hover:bg-muted">
        {label}
      </button>
    </form>
  );
}
