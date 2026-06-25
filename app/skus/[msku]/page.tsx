import { eq, desc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { settlementTransactions, landedCosts, skus } from "@/db/schema";
import { safeQuery } from "@/lib/safe";
import { DbError, EmptyState } from "@/components/db-error";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, THead, TR, TH, TD, Money } from "@/components/ui/table";
import { aggregateSettlement } from "@/lib/accounting/settlement-metrics";
import { computeCogs } from "@/lib/accounting/cogs";

export const dynamic = "force-dynamic";

export default async function SkuDetail({
  params,
}: {
  params: Promise<{ msku: string }>;
}) {
  const { msku: rawMsku } = await params;
  const msku = decodeURIComponent(rawMsku);

  const res = await safeQuery(async () => {
    const db = getDb();
    const [sku] = await db.select().from(skus).where(eq(skus.msku, msku));
    const txs = await db
      .select()
      .from(settlementTransactions)
      .where(eq(settlementTransactions.msku, msku))
      .orderBy(desc(settlementTransactions.posted_date))
      .limit(1000);
    const [cost] = await db
      .select()
      .from(landedCosts)
      .where(eq(landedCosts.msku, msku))
      .orderBy(desc(landedCosts.effective_date))
      .limit(1);
    return { sku, txs, cost };
  });
  if (!res.ok) return <DbError error={res.error} />;
  const { sku, txs, cost } = res.data;
  if (txs.length === 0 && !sku)
    return <EmptyState message={`No data for ${msku}.`} />;

  const m = aggregateSettlement(txs);
  const landed = cost?.landed_cost_cents ?? 0;
  const { cogs_cents } = computeCogs([
    { msku, net_units_sold: m.units_sold_net, landed_cost_cents: landed },
  ]);
  const grossMargin = m.net_sales_cents + cogs_cents;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">{msku}</h1>
      {sku ? (
        <p className="text-sm text-muted-foreground">
          {sku.brand} · {sku.product_name} · ASIN {sku.asin ?? "—"}
        </p>
      ) : null}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Stat label="Net sales" cents={m.net_sales_cents} />
        <Stat label="FBA fees" cents={m.fba_fee_cents} />
        <Stat label="Net commission" cents={m.net_commission_cents} />
        <Stat label="COGS" cents={cogs_cents} />
        <Stat label="Gross margin" cents={grossMargin} />
        <Stat label="Landed/unit" cents={landed} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            Sales history ({m.units_sold_net} net units, {txs.length} lines)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <THead>
              <TR>
                <TH>Posted</TH>
                <TH>Type</TH>
                <TH>Description</TH>
                <TH className="text-right">Qty</TH>
                <TH className="text-right">Amount</TH>
              </TR>
            </THead>
            <tbody>
              {txs.slice(0, 300).map((t) => (
                <TR key={t.id}>
                  <TD>{new Date(t.posted_date).toISOString().slice(0, 10)}</TD>
                  <TD>{t.transaction_type}</TD>
                  <TD>{t.amount_description}</TD>
                  <TD className="text-right tabular-nums">{t.quantity}</TD>
                  <TD className="text-right"><Money cents={t.amount_cents} /></TD>
                </TR>
              ))}
            </tbody>
          </Table>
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
