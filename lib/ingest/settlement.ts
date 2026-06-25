import { getDb } from "@/db/client";
import { settlements, settlementTransactions } from "@/db/schema";
import { writeAudit, type AuditEntry } from "@/lib/audit";
import { aggregateSettlement } from "@/lib/accounting/settlement-metrics";
import type { SettlementParseResult } from "@/lib/parsers/types";
import { chunk, emptyResult, INSERT_CHUNK, type IngestResult } from "./types";

/**
 * Idempotent settlement ingest. Re-running the same file inserts nothing new
 * (deterministic transaction ids + ON CONFLICT DO NOTHING). Writes audit rows
 * for every newly inserted transaction and updates the settlement summary.
 */
export async function ingestSettlement(
  parsed: SettlementParseResult,
  opts: { rawFileUrl?: string | null; sourceRef?: string | null } = {},
): Promise<IngestResult> {
  const db = getDb();
  const result = emptyResult();
  const { header, transactions } = parsed;

  // 1. Upsert the settlement header (deposit info, raw file url).
  await db
    .insert(settlements)
    .values({
      settlement_id: header.settlement_id,
      start_date: header.start_date ?? "1970-01-01",
      end_date: header.end_date ?? "1970-01-01",
      deposit_date: header.deposit_date ?? null,
      deposit_amount_cents: header.deposit_amount_cents ?? null,
      raw_file_url: opts.rawFileUrl ?? null,
    })
    .onConflictDoUpdate({
      target: settlements.settlement_id,
      set: {
        start_date: header.start_date ?? "1970-01-01",
        end_date: header.end_date ?? "1970-01-01",
        deposit_date: header.deposit_date ?? null,
        deposit_amount_cents: header.deposit_amount_cents ?? null,
        raw_file_url: opts.rawFileUrl ?? null,
      },
    });

  // 2. Insert transactions idempotently, chunked. RETURNING yields only the
  //    rows actually inserted (ON CONFLICT DO NOTHING skips dupes), so the
  //    returned count is the true "inserted" number.
  const auditEntries: AuditEntry[] = [];
  for (const part of chunk(transactions, INSERT_CHUNK)) {
    const inserted = await db
      .insert(settlementTransactions)
      .values(part)
      .onConflictDoNothing({ target: settlementTransactions.id })
      .returning({ id: settlementTransactions.id });

    result.inserted += inserted.length;
    for (const row of inserted) {
      const tx = part.find((t) => t.id === row.id);
      auditEntries.push({
        table_name: "settlement_transactions",
        record_id: row.id,
        action: "insert",
        field_name: "amount_cents",
        old_value: null,
        new_value: tx ? String(tx.amount_cents) : null,
        source: "upload:settlement",
        source_ref: opts.sourceRef ?? opts.rawFileUrl ?? header.settlement_id,
      });
    }
  }
  result.skipped = transactions.length - result.inserted;

  // 3. Audit the settlement header + transaction batch.
  auditEntries.push({
    table_name: "settlements",
    record_id: header.settlement_id,
    action: "insert",
    field_name: "deposit_amount_cents",
    new_value: String(header.deposit_amount_cents ?? ""),
    source: "upload:settlement",
    source_ref: opts.sourceRef ?? opts.rawFileUrl ?? header.settlement_id,
  });
  for (const batch of chunk(auditEntries, INSERT_CHUNK)) {
    await writeAudit(db, batch);
  }

  // 4. Summary stats for the upload UI.
  const metrics = aggregateSettlement(transactions);
  result.summary = {
    settlement_id: header.settlement_id,
    gross_sales_cents: metrics.gross_sales_cents,
    net_sales_cents: metrics.net_sales_cents,
    net_commission_cents: metrics.net_commission_cents,
    fba_fee_cents: metrics.fba_fee_cents,
    units_sold_net: metrics.units_sold_net,
    deposit_amount_cents: header.deposit_amount_cents ?? 0,
    transactions_total: transactions.length,
  };

  return result;
}
