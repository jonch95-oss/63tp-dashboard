"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { landedCosts, skus } from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { toCents } from "@/lib/money";

/**
 * Upsert a landed cost record for a SKU. landed_cost_cents is the SUM of its
 * components (product + prep + inbound + melio fee) — each tracked separately
 * for traceability. A new effective_date row supersedes older ones for sales on
 * or after that date.
 */
export async function saveLandedCost(formData: FormData) {
  const db = getDb();
  const msku = String(formData.get("msku") || "").trim();
  if (!msku) return;

  const product = toCents(String(formData.get("product_cost") || "0"));
  const prep = toCents(String(formData.get("prep_cost") || "0"));
  const inbound = toCents(String(formData.get("inbound_cost") || "0"));
  const melio = toCents(String(formData.get("melio_fee") || "0"));
  const landed = product + prep + inbound + melio;
  const effective_date =
    (formData.get("effective_date") as string) ||
    new Date().toISOString().slice(0, 10);

  // Ensure the SKU row exists (FK).
  await db
    .insert(skus)
    .values({ msku })
    .onConflictDoNothing({ target: skus.msku });

  const [row] = await db
    .insert(landedCosts)
    .values({
      msku,
      effective_date,
      product_cost_cents: product,
      prep_cost_cents: prep,
      inbound_cost_cents: inbound,
      melio_fee_cents: melio,
      landed_cost_cents: landed,
      notes: (formData.get("notes") as string) || null,
    })
    .returning({ id: landedCosts.id });

  await writeAudit(db, [
    {
      table_name: "landed_costs",
      record_id: String(row?.id ?? msku),
      action: "insert",
      field_name: "landed_cost_cents",
      new_value: String(landed),
      source: "manual",
    },
  ]);
  revalidatePath("/landed-costs");
  revalidatePath("/skus");
}
