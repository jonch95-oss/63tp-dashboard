"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { findings, type FindingSeverity } from "@/db/schema";
import { writeAudit } from "@/lib/audit";

export async function updateFindingStatus(formData: FormData) {
  const id = Number(formData.get("id"));
  const status = String(formData.get("status"));
  const notes = (formData.get("notes") as string) || null;
  if (!id || !status) return;

  const db = getDb();
  const [before] = await db
    .select({ status: findings.status })
    .from(findings)
    .where(eq(findings.id, id));

  await db
    .update(findings)
    .set({
      status,
      resolved_notes: notes,
      resolved_at:
        status === "resolved" || status === "dismissed" ? new Date() : null,
    })
    .where(eq(findings.id, id));

  await writeAudit(db, [
    {
      table_name: "findings",
      record_id: String(id),
      action: "update",
      field_name: "status",
      old_value: before?.status ?? null,
      new_value: status,
      source: "manual",
    },
  ]);
  revalidatePath("/findings");
  revalidatePath("/");
}

export async function createFinding(formData: FormData) {
  const db = getDb();
  const severity = (String(formData.get("severity")) || "medium") as FindingSeverity;
  const msku = (formData.get("msku") as string) || null;
  const message = String(formData.get("message") || "").trim();
  if (!message) return;

  const [inserted] = await db
    .insert(findings)
    .values({
      finding_type: "manual",
      severity,
      msku,
      message,
      status: "open",
      context_json: { source: "manual" },
    })
    .returning({ id: findings.id });

  if (inserted) {
    await writeAudit(db, [
      {
        table_name: "findings",
        record_id: String(inserted.id),
        action: "insert",
        field_name: "status",
        new_value: "open",
        source: "manual",
      },
    ]);
  }
  revalidatePath("/findings");
}
