"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  purchaseOrders,
  poLineItems,
  PO_STATES,
  type PoState,
} from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { toCents } from "@/lib/money";

/**
 * Create a purchase order with line items. EUR (or any non-USD) invoices store
 * the native total, the FX rate locked at PO date, and the USD-converted total
 * (see accounting rule 6).
 */
export async function createPurchaseOrder(formData: FormData) {
  const db = getDb();
  const vendor = String(formData.get("vendor") || "").trim();
  if (!vendor) return;
  const currency = (String(formData.get("currency")) || "USD").toUpperCase();
  const fxRateStr = (formData.get("fx_rate") as string) || "";
  const fxRate = fxRateStr ? parseFloat(fxRateStr) : currency === "USD" ? 1 : null;

  const totalCents = toCents(String(formData.get("total") || "0"));
  const totalUsdCents =
    currency === "USD"
      ? totalCents
      : fxRate
        ? Math.round(totalCents * fxRate)
        : totalCents;
  const depositCents = toCents(String(formData.get("deposit_paid") || "0"));

  const state = (String(formData.get("state")) || "sales_order") as PoState;
  if (!PO_STATES.includes(state)) return;

  const [po] = await db
    .insert(purchaseOrders)
    .values({
      vendor,
      po_number: (formData.get("po_number") as string) || null,
      state,
      ordered_date: (formData.get("ordered_date") as string) || null,
      currency,
      total_cents: totalCents,
      total_usd_cents: totalUsdCents,
      fx_rate: fxRate ? String(fxRate) : null,
      deposit_paid_cents: depositCents,
      balance_due_cents: totalUsdCents - depositCents,
      notes: (formData.get("notes") as string) || null,
    })
    .returning({ id: purchaseOrders.id });

  const poId = po!.id;

  // Line items arrive as parallel arrays line_msku[], line_units[], line_price[].
  const mskus = formData.getAll("line_msku").map(String);
  const unitsArr = formData.getAll("line_units").map(String);
  const pricesArr = formData.getAll("line_price").map(String);
  const descArr = formData.getAll("line_desc").map(String);
  for (let i = 0; i < mskus.length; i++) {
    const units = parseInt(unitsArr[i] || "0", 10);
    if (!units) continue;
    const unitPrice = toCents(pricesArr[i] || "0");
    await db.insert(poLineItems).values({
      po_id: poId,
      msku: mskus[i] || null,
      description: descArr[i] || null,
      units_ordered: units,
      units_invoiced: units,
      unit_price_cents: unitPrice,
      line_total_cents: unitPrice * units,
    });
  }

  await writeAudit(db, [
    {
      table_name: "purchase_orders",
      record_id: String(poId),
      action: "insert",
      field_name: "state",
      new_value: state,
      source: "manual",
    },
  ]);
  revalidatePath("/pos");
  redirect(`/pos/${poId}`);
}

/** Advance / change a PO's state and log the transition. */
export async function transitionPoState(formData: FormData) {
  const db = getDb();
  const id = Number(formData.get("id"));
  const newState = String(formData.get("state")) as PoState;
  if (!id || !PO_STATES.includes(newState)) return;

  const [before] = await db
    .select()
    .from(purchaseOrders)
    .where(eq(purchaseOrders.id, id));
  if (!before) return;

  const set: Partial<typeof purchaseOrders.$inferInsert> = { state: newState };
  // Cash / delivery side effects per state machine.
  if (newState === "paid") {
    set.deposit_paid_cents = before.total_usd_cents;
    set.balance_due_cents = 0;
  }
  if (newState === "received_at_fba" || newState === "received_at_prep") {
    set.delivered_date =
      (formData.get("delivered_date") as string) ||
      new Date().toISOString().slice(0, 10);
  }

  await db.update(purchaseOrders).set(set).where(eq(purchaseOrders.id, id));

  await writeAudit(db, [
    {
      table_name: "purchase_orders",
      record_id: String(id),
      action: "state_transition",
      field_name: "state",
      old_value: before.state,
      new_value: newState,
      source: "manual",
    },
  ]);
  revalidatePath(`/pos/${id}`);
  revalidatePath("/pos");
}
