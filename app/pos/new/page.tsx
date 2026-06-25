import { createPurchaseOrder } from "@/lib/actions/pos";
import { PO_STATES } from "@/db/schema";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

// Server-rendered manual PO form. Up to 8 line-item rows (parallel array fields)
// keeps this a pure server component — no client JS needed for Phase 1.
const LINE_ROWS = 8;

export default function NewPoPage() {
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-xl font-semibold">New Purchase Order</h1>
      <form action={createPurchaseOrder} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Header</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 text-sm">
            <Field label="Vendor" name="vendor" required />
            <Field label="PO number" name="po_number" />
            <label className="flex flex-col gap-1">
              <span className="text-muted-foreground">State</span>
              <select name="state" defaultValue="sales_order" className="rounded-md border border-border px-2 py-1.5">
                {PO_STATES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <Field label="Ordered date" name="ordered_date" type="date" />
            <Field label="Currency" name="currency" defaultValue="USD" />
            <Field label="FX rate (native→USD, blank for USD)" name="fx_rate" placeholder="1.08" />
            <Field label="Total (native currency)" name="total" placeholder="0.00" />
            <Field label="Deposit paid (USD)" name="deposit_paid" placeholder="0.00" />
            <label className="col-span-2 flex flex-col gap-1">
              <span className="text-muted-foreground">Notes</span>
              <textarea name="notes" className="rounded-md border border-border px-2 py-1.5" rows={2} />
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Line items</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="grid grid-cols-12 gap-2 text-xs text-muted-foreground">
              <span className="col-span-3">MSKU</span>
              <span className="col-span-4">Description</span>
              <span className="col-span-2">Units</span>
              <span className="col-span-3">Unit price</span>
            </div>
            {Array.from({ length: LINE_ROWS }).map((_, i) => (
              <div key={i} className="grid grid-cols-12 gap-2">
                <input name="line_msku" className="col-span-3 rounded-md border border-border px-2 py-1" />
                <input name="line_desc" className="col-span-4 rounded-md border border-border px-2 py-1" />
                <input name="line_units" className="col-span-2 rounded-md border border-border px-2 py-1" />
                <input name="line_price" className="col-span-3 rounded-md border border-border px-2 py-1" placeholder="0.00" />
              </div>
            ))}
            <p className="text-xs text-muted-foreground">
              Empty rows are ignored. Currency conversion: total_usd = total ×
              FX rate, locked at PO date.
            </p>
          </CardContent>
        </Card>

        <button className="rounded-md bg-foreground text-background px-4 py-2 text-sm font-medium">
          Create PO
        </button>
      </form>
    </div>
  );
}

function Field({
  label,
  name,
  type = "text",
  required,
  defaultValue,
  placeholder,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  defaultValue?: string;
  placeholder?: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-muted-foreground">{label}</span>
      <input
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        placeholder={placeholder}
        className="rounded-md border border-border px-2 py-1.5"
      />
    </label>
  );
}
