import { sql, desc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { inventoryLedger } from "@/db/schema";
import { safeQuery } from "@/lib/safe";
import { DbError, EmptyState } from "@/components/db-error";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, THead, TR, TH, TD } from "@/components/ui/table";
import { getSkuMetrics } from "@/lib/metrics/skus";

export const dynamic = "force-dynamic";

export default async function InventoryPage() {
  const res = await safeQuery(async () => {
    const db = getDb();
    const metrics = await getSkuMetrics();
    const ledger = await db
      .select()
      .from(inventoryLedger)
      .orderBy(desc(inventoryLedger.event_date))
      .limit(100);
    const [snap] = await db.execute(sql`
      SELECT MAX(snapshot_date) AS d FROM fba_inventory_snapshots
    `).then((r) => r.rows as Record<string, unknown>[]);
    return { metrics, ledger, snapshotDate: snap?.d ?? null };
  });
  if (!res.ok) return <DbError error={res.error} />;
  const { metrics, ledger, snapshotDate } = res.data;
  const withStock = metrics.filter(
    (m) => m.units_sellable > 0 || m.units_unsellable > 0,
  );

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Inventory</h1>

      <Card>
        <CardHeader>
          <CardTitle>
            Current FBA inventory{" "}
            {snapshotDate ? `(snapshot ${snapshotDate})` : ""}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {withStock.length === 0 ? (
            <EmptyState message="No FBA inventory snapshot yet." />
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>MSKU</TH>
                  <TH>Brand</TH>
                  <TH className="text-right">Sellable</TH>
                  <TH className="text-right">Unsellable</TH>
                </TR>
              </THead>
              <tbody>
                {withStock.map((m) => (
                  <TR key={m.msku}>
                    <TD>{m.msku}</TD>
                    <TD>{m.brand ?? "—"}</TD>
                    <TD className="text-right tabular-nums">{m.units_sellable}</TD>
                    <TD className="text-right tabular-nums">{m.units_unsellable}</TD>
                  </TR>
                ))}
              </tbody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent ledger events</CardTitle>
        </CardHeader>
        <CardContent>
          {ledger.length === 0 ? (
            <EmptyState message="No inventory ledger events yet." />
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>Date</TH>
                  <TH>MSKU</TH>
                  <TH>Event</TH>
                  <TH>FC</TH>
                  <TH>Disposition</TH>
                  <TH className="text-right">Qty</TH>
                </TR>
              </THead>
              <tbody>
                {ledger.map((e) => (
                  <TR key={e.id}>
                    <TD>{e.event_date}</TD>
                    <TD>{e.msku ?? "—"}</TD>
                    <TD>{e.event_type}</TD>
                    <TD>{e.fulfillment_center ?? "—"}</TD>
                    <TD>{e.disposition ?? "—"}</TD>
                    <TD className="text-right tabular-nums">{e.quantity}</TD>
                  </TR>
                ))}
              </tbody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
