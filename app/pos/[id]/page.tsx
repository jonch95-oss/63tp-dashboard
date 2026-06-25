import { eq, desc, and } from "drizzle-orm";
import { getDb } from "@/db/client";
import { purchaseOrders, poLineItems, auditLog, PO_STATES } from "@/db/schema";
import { safeQuery } from "@/lib/safe";
import { DbError, EmptyState } from "@/components/db-error";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, THead, TR, TH, TD, Money } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { transitionPoState } from "@/lib/actions/pos";

export const dynamic = "force-dynamic";

export default async function PoDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const poId = Number(id);

  const res = await safeQuery(async () => {
    const db = getDb();
    const [po] = await db
      .select()
      .from(purchaseOrders)
      .where(eq(purchaseOrders.id, poId));
    const lines = await db
      .select()
      .from(poLineItems)
      .where(eq(poLineItems.po_id, poId));
    const history = await db
      .select()
      .from(auditLog)
      .where(
        and(eq(auditLog.table_name, "purchase_orders"), eq(auditLog.record_id, String(poId))),
      )
      .orderBy(desc(auditLog.changed_at))
      .limit(50);
    return { po, lines, history };
  });
  if (!res.ok) return <DbError error={res.error} />;
  const { po, lines, history } = res.data;
  if (!po) return <EmptyState message={`PO #${poId} not found.`} />;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-semibold">
          PO {po.po_number ?? `#${po.id}`} — {po.vendor}
        </h1>
        <Badge variant="info">{po.state}</Badge>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Stat label="Total (native)" cents={po.total_cents} currency={po.currency ?? "USD"} />
        <Stat label="Total (USD)" cents={po.total_usd_cents} />
        <Stat label="Deposit paid" cents={po.deposit_paid_cents} />
        <Stat label="Balance due" cents={po.balance_due_cents} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Line items</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <THead>
              <TR>
                <TH>MSKU</TH>
                <TH>Description</TH>
                <TH className="text-right">Ordered</TH>
                <TH className="text-right">Invoiced</TH>
                <TH className="text-right">Recv FBA</TH>
                <TH className="text-right">Unit</TH>
                <TH className="text-right">Line total</TH>
              </TR>
            </THead>
            <tbody>
              {lines.map((l) => (
                <TR key={l.id}>
                  <TD>{l.msku ?? "—"}</TD>
                  <TD>{l.description ?? "—"}</TD>
                  <TD className="text-right tabular-nums">{l.units_ordered}</TD>
                  <TD className="text-right tabular-nums">{l.units_invoiced ?? "—"}</TD>
                  <TD className="text-right tabular-nums">{l.units_received_fba}</TD>
                  <TD className="text-right"><Money cents={l.unit_price_cents} /></TD>
                  <TD className="text-right"><Money cents={l.line_total_cents} /></TD>
                </TR>
              ))}
            </tbody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Change state</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={transitionPoState} className="flex flex-wrap items-end gap-3 text-sm">
            <input type="hidden" name="id" value={po.id} />
            <label className="flex flex-col gap-1">
              <span className="text-muted-foreground">New state</span>
              <select name="state" defaultValue={po.state} className="rounded-md border border-border px-2 py-1.5">
                {PO_STATES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-muted-foreground">Delivered date (for received states)</span>
              <input type="date" name="delivered_date" className="rounded-md border border-border px-2 py-1.5" />
            </label>
            <button className="rounded-md bg-foreground text-background px-3 py-1.5 font-medium">
              Apply transition
            </button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>State / audit history</CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <EmptyState message="No history yet." />
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>When</TH>
                  <TH>Action</TH>
                  <TH>Field</TH>
                  <TH>From → To</TH>
                  <TH>Source</TH>
                </TR>
              </THead>
              <tbody>
                {history.map((h) => (
                  <TR key={h.id}>
                    <TD>{h.changed_at ? new Date(h.changed_at).toISOString().slice(0, 16).replace("T", " ") : "—"}</TD>
                    <TD>{h.action}</TD>
                    <TD>{h.field_name ?? "—"}</TD>
                    <TD>{h.old_value ?? "—"} → {h.new_value ?? "—"}</TD>
                    <TD>{h.source ?? "—"}</TD>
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

function Stat({
  label,
  cents,
  currency,
}: {
  label: string;
  cents: number | null;
  currency?: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{label}{currency && currency !== "USD" ? ` (${currency})` : ""}</CardTitle>
      </CardHeader>
      <CardContent className="text-lg font-semibold">
        <Money cents={cents} />
      </CardContent>
    </Card>
  );
}
