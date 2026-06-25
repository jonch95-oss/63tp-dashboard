import { desc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { landedCosts } from "@/db/schema";
import { safeQuery } from "@/lib/safe";
import { DbError, EmptyState } from "@/components/db-error";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, THead, TR, TH, TD, Money } from "@/components/ui/table";
import { saveLandedCost } from "@/lib/actions/landed-costs";

export const dynamic = "force-dynamic";

export default async function LandedCostsPage() {
  const res = await safeQuery(async () =>
    getDb().select().from(landedCosts).orderBy(desc(landedCosts.effective_date)).limit(500),
  );
  if (!res.ok) return <DbError error={res.error} />;
  const rows = res.data;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Landed Costs</h1>

      <Card>
        <CardHeader>
          <CardTitle>Add / update landed cost</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={saveLandedCost} className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
            <Field label="MSKU" name="msku" required />
            <Field label="Effective date" name="effective_date" type="date" />
            <Field label="Product cost" name="product_cost" placeholder="0.00" />
            <Field label="Prep cost" name="prep_cost" placeholder="0.00" />
            <Field label="Inbound cost" name="inbound_cost" placeholder="0.00" />
            <Field label="Melio fee" name="melio_fee" placeholder="0.00" />
            <label className="col-span-2 md:col-span-3 flex flex-col gap-1">
              <span className="text-muted-foreground">Notes</span>
              <input name="notes" className="rounded-md border border-border px-2 py-1.5" />
            </label>
            <div className="col-span-2 md:col-span-3">
              <button className="rounded-md bg-foreground text-background px-3 py-1.5 font-medium">
                Save (landed = product + prep + inbound + melio)
              </button>
            </div>
          </form>
        </CardContent>
      </Card>

      {rows.length === 0 ? (
        <EmptyState message="No landed costs recorded yet." />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>MSKU</TH>
              <TH>Effective</TH>
              <TH className="text-right">Product</TH>
              <TH className="text-right">Prep</TH>
              <TH className="text-right">Inbound</TH>
              <TH className="text-right">Melio</TH>
              <TH className="text-right">Landed</TH>
            </TR>
          </THead>
          <tbody>
            {rows.map((c) => (
              <TR key={c.id}>
                <TD>{c.msku}</TD>
                <TD>{c.effective_date}</TD>
                <TD className="text-right"><Money cents={c.product_cost_cents} /></TD>
                <TD className="text-right"><Money cents={c.prep_cost_cents} /></TD>
                <TD className="text-right"><Money cents={c.inbound_cost_cents} /></TD>
                <TD className="text-right"><Money cents={c.melio_fee_cents} /></TD>
                <TD className="text-right font-medium"><Money cents={c.landed_cost_cents} /></TD>
              </TR>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}

function Field({
  label,
  name,
  type = "text",
  required,
  placeholder,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-muted-foreground">{label}</span>
      <input
        name={name}
        type={type}
        required={required}
        placeholder={placeholder}
        className="rounded-md border border-border px-2 py-1.5"
      />
    </label>
  );
}
