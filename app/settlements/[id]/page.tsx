import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { settlements, settlementTransactions } from "@/db/schema";
import { safeQuery } from "@/lib/safe";
import { DbError, EmptyState } from "@/components/db-error";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, THead, TR, TH, TD, Money } from "@/components/ui/table";
import { aggregateSettlement } from "@/lib/accounting/settlement-metrics";

export const dynamic = "force-dynamic";

export default async function SettlementDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const settlementId = decodeURIComponent(id);

  const res = await safeQuery(async () => {
    const db = getDb();
    const [header] = await db
      .select()
      .from(settlements)
      .where(eq(settlements.settlement_id, settlementId));
    const txs = await db
      .select()
      .from(settlementTransactions)
      .where(eq(settlementTransactions.settlement_id, settlementId))
      .limit(2000);
    return { header, txs };
  });
  if (!res.ok) return <DbError error={res.error} />;
  const { header, txs } = res.data;
  if (!header) return <EmptyState message={`Settlement ${settlementId} not found.`} />;

  const m = aggregateSettlement(txs);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Settlement {settlementId}</h1>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Stat label="Gross sales" cents={m.gross_sales_cents} />
        <Stat label="Net sales" cents={m.net_sales_cents} />
        <Stat label="FBA fees" cents={m.fba_fee_cents} />
        <Stat label="Net commission" cents={m.net_commission_cents} />
        <Stat label="Refund revenue" cents={m.refund_revenue_cents} />
        <Stat label="Deposit (reported)" cents={header.deposit_amount_cents} />
        <Stat label="Sum of all lines" cents={m.total_cents} />
        <PlainStat label="Units sold (net)" value={m.units_sold_net} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Transactions ({txs.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <THead>
              <TR>
                <TH>Posted</TH>
                <TH>Type</TH>
                <TH>Description</TH>
                <TH>MSKU</TH>
                <TH>Order</TH>
                <TH className="text-right">Qty</TH>
                <TH className="text-right">Amount</TH>
              </TR>
            </THead>
            <tbody>
              {txs.slice(0, 500).map((t) => (
                <TR key={t.id}>
                  <TD>{new Date(t.posted_date).toISOString().slice(0, 10)}</TD>
                  <TD>{t.transaction_type}</TD>
                  <TD>{t.amount_description}</TD>
                  <TD>{t.msku ?? "—"}</TD>
                  <TD className="font-mono text-xs">{t.order_id ?? "—"}</TD>
                  <TD className="text-right tabular-nums">{t.quantity}</TD>
                  <TD className="text-right">
                    <Money cents={t.amount_cents} />
                  </TD>
                </TR>
              ))}
            </tbody>
          </Table>
          {txs.length > 500 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Showing first 500 of {txs.length} transactions.
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ label, cents }: { label: string; cents: number | null }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{label}</CardTitle>
      </CardHeader>
      <CardContent className="text-lg font-semibold">
        <Money cents={cents} />
      </CardContent>
    </Card>
  );
}

function PlainStat({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{label}</CardTitle>
      </CardHeader>
      <CardContent className="text-lg font-semibold tabular-nums">{value}</CardContent>
    </Card>
  );
}
