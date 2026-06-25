import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { safeQuery } from "@/lib/safe";
import { DbError } from "@/components/db-error";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RunFindingsButton } from "@/components/run-findings-button";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const res = await safeQuery(async () => {
    const db = getDb();
    const counts = await db.execute(sql`
      SELECT
        (SELECT COUNT(*) FROM settlements)::int AS settlements,
        (SELECT COUNT(*) FROM settlement_transactions)::int AS transactions,
        (SELECT COUNT(*) FROM inventory_ledger)::int AS ledger,
        (SELECT COUNT(*) FROM fba_inventory_snapshots)::int AS fba,
        (SELECT COUNT(*) FROM reimbursements)::int AS reimbursements,
        (SELECT COUNT(*) FROM purchase_orders)::int AS pos,
        (SELECT COUNT(*) FROM findings WHERE status='open')::int AS open_findings,
        (SELECT COUNT(*) FROM uploaded_files)::int AS uploads,
        (SELECT COUNT(*) FROM audit_log)::int AS audit
    `);
    return counts.rows[0] as Record<string, number>;
  });

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Settings</h1>

      <Card>
        <CardHeader>
          <CardTitle>Manual triggers</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <RunFindingsButton />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Database row counts (debug)</CardTitle>
        </CardHeader>
        <CardContent>
          {!res.ok ? (
            <DbError error={res.error} />
          ) : (
            <div className="grid grid-cols-3 gap-3 text-sm">
              {Object.entries(res.data).map(([k, v]) => (
                <div key={k} className="rounded-md border border-border p-2">
                  <div className="text-xs text-muted-foreground">{k}</div>
                  <div className="text-lg font-semibold tabular-nums">{v}</div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Environment</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-1">
          <p>DATABASE_URL: {process.env.DATABASE_URL ? "configured" : "not set"}</p>
          <p>BLOB_READ_WRITE_TOKEN: {process.env.BLOB_READ_WRITE_TOKEN ? "configured" : "not set"}</p>
          <p>ANTHROPIC_API_KEY: {process.env.ANTHROPIC_API_KEY ? "configured (Phase 2)" : "not set"}</p>
        </CardContent>
      </Card>
    </div>
  );
}
