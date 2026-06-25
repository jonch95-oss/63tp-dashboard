import Link from "next/link";
import { desc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { purchaseOrders, PO_STATES } from "@/db/schema";
import { safeQuery } from "@/lib/safe";
import { DbError, EmptyState } from "@/components/db-error";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, THead, TR, TH, TD, Money } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function PosPage() {
  const res = await safeQuery(async () =>
    getDb().select().from(purchaseOrders).orderBy(desc(purchaseOrders.id)),
  );
  if (!res.ok) return <DbError error={res.error} />;
  const rows = res.data;

  const grouped = new Map<string, typeof rows>();
  for (const state of PO_STATES) grouped.set(state, []);
  for (const po of rows) {
    const arr = grouped.get(po.state) ?? [];
    arr.push(po);
    grouped.set(po.state, arr);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Purchase Orders</h1>
        <Link
          href="/pos/new"
          className="rounded-md bg-foreground text-background px-3 py-1.5 text-sm font-medium"
        >
          New PO
        </Link>
      </div>
      {rows.length === 0 ? (
        <EmptyState message="No purchase orders yet. Create one manually." />
      ) : (
        PO_STATES.map((state) => {
          const list = grouped.get(state) ?? [];
          if (list.length === 0) return null;
          return (
            <Card key={state}>
              <CardHeader>
                <CardTitle>
                  {state} ({list.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <THead>
                    <TR>
                      <TH>PO</TH>
                      <TH>Vendor</TH>
                      <TH>Ordered</TH>
                      <TH className="text-right">Total (USD)</TH>
                      <TH className="text-right">Balance due</TH>
                      <TH>Currency</TH>
                    </TR>
                  </THead>
                  <tbody>
                    {list.map((po) => (
                      <TR key={po.id}>
                        <TD>
                          <Link href={`/pos/${po.id}`} className="text-blue-600 underline">
                            {po.po_number ?? `#${po.id}`}
                          </Link>
                        </TD>
                        <TD>{po.vendor}</TD>
                        <TD>{po.ordered_date ?? "—"}</TD>
                        <TD className="text-right"><Money cents={po.total_usd_cents} /></TD>
                        <TD className="text-right"><Money cents={po.balance_due_cents} /></TD>
                        <TD>
                          {po.currency !== "USD" ? (
                            <Badge variant="info">{po.currency} @ {po.fx_rate}</Badge>
                          ) : (
                            "USD"
                          )}
                        </TD>
                      </TR>
                    ))}
                  </tbody>
                </Table>
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
}
