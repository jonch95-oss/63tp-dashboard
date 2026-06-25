import Link from "next/link";
import { safeQuery } from "@/lib/safe";
import { DbError, EmptyState } from "@/components/db-error";
import { Table, THead, TR, TH, TD, Money } from "@/components/ui/table";
import { getSkuMetrics } from "@/lib/metrics/skus";

export const dynamic = "force-dynamic";

export default async function SkusPage() {
  const res = await safeQuery(getSkuMetrics);
  if (!res.ok) return <DbError error={res.error} />;
  const rows = res.data;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">SKUs</h1>
      {rows.length === 0 ? (
        <EmptyState message="No SKU data yet. Upload settlements and FBA inventory." />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>MSKU</TH>
              <TH>Brand</TH>
              <TH className="text-right">Sold (net)</TH>
              <TH className="text-right">Sellable</TH>
              <TH className="text-right">Unsellable</TH>
              <TH className="text-right">Net sales</TH>
              <TH className="text-right">Landed/unit</TH>
              <TH className="text-right">Gross margin</TH>
            </TR>
          </THead>
          <tbody>
            {rows.map((s) => (
              <TR key={s.msku}>
                <TD>
                  <Link
                    href={`/skus/${encodeURIComponent(s.msku)}`}
                    className="text-blue-600 underline"
                  >
                    {s.msku}
                  </Link>
                </TD>
                <TD>{s.brand ?? "—"}</TD>
                <TD className="text-right tabular-nums">{s.units_sold_net}</TD>
                <TD className="text-right tabular-nums">{s.units_sellable}</TD>
                <TD className="text-right tabular-nums">{s.units_unsellable}</TD>
                <TD className="text-right"><Money cents={s.net_sales_cents} /></TD>
                <TD className="text-right">
                  {s.landed_cost_cents ? <Money cents={s.landed_cost_cents} /> : <span className="text-yellow-600">none</span>}
                </TD>
                <TD className="text-right"><Money cents={s.gross_margin_cents} /></TD>
              </TR>
            ))}
          </tbody>
        </Table>
      )}
      <p className="text-xs text-muted-foreground">
        Gross margin = net sales + COGS (COGS = net units sold × landed cost,
        never derived from purchases). SKUs marked “none” have no landed cost on
        file — add one under Landed Costs for accurate margins.
      </p>
    </div>
  );
}
