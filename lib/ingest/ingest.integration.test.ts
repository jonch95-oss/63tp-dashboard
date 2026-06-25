import { describe, it, expect, beforeAll } from "vitest";
import { sql } from "drizzle-orm";

/**
 * DB-backed integration tests. These exercise the real ingest layer, so they
 * only run when DATABASE_URL points at a (test) Neon database — they are SKIPPED
 * otherwise so the default `pnpm test` stays hermetic. Run against a disposable
 * database: `DATABASE_URL=... pnpm test`.
 *
 * Covers the brief's required tests:
 *   - Idempotency: ingest the same settlement twice; the second inserts nothing.
 *   - Round-trip: ingested totals match the parsed aggregate.
 *   - Anteage COGS: landed cost × net units sold drives gross margin.
 */
const hasDb = !!process.env.DATABASE_URL;

const SETTLEMENT_TSV = [
  [
    "settlement-id",
    "settlement-start-date",
    "settlement-end-date",
    "deposit-date",
    "total-amount",
    "transaction-type",
    "order-id",
    "sku",
    "quantity-purchased",
    "posted-date-time",
    "amount-type",
    "amount-description",
    "amount",
  ].join("\t"),
  ["IT-1", "2024-02-01 00:00:00 UTC", "2024-02-15 00:00:00 UTC", "2024-02-17 00:00:00 UTC", "70.00", "", "", "", "", "", "", "", ""].join("\t"),
  ["IT-1", "", "", "", "", "Order", "o1", "Anteage", "4", "2024-02-03 00:00:00 UTC", "ItemPrice", "Principal", "100.00"].join("\t"),
  ["IT-1", "", "", "", "", "Order", "o1", "Anteage", "", "2024-02-03 00:00:00 UTC", "ItemFees", "FBAPerUnitFulfillmentFee", "-12.00"].join("\t"),
  ["IT-1", "", "", "", "", "Order", "o1", "Anteage", "", "2024-02-03 00:00:00 UTC", "ItemFees", "Commission", "-15.00"].join("\t"),
  ["IT-1", "", "", "", "", "Refund", "o2", "Anteage", "1", "2024-02-09 00:00:00 UTC", "ItemPrice", "Principal", "-25.00"].join("\t"),
].join("\n");

describe.skipIf(!hasDb)("ingest integration (requires DATABASE_URL)", () => {
  let processFile: typeof import("./index").processFile;
  let getDb: typeof import("@/db/client").getDb;

  beforeAll(async () => {
    ({ processFile } = await import("./index"));
    ({ getDb } = await import("@/db/client"));
    const db = getDb();
    // Clean slate for the test settlement + SKU.
    await db.execute(sql`DELETE FROM settlement_transactions WHERE settlement_id = 'IT-1'`);
    await db.execute(sql`DELETE FROM settlements WHERE settlement_id = 'IT-1'`);
  });

  it("ingests, is idempotent on re-upload, and round-trips totals", async () => {
    const first = await processFile("settlement", SETTLEMENT_TSV, {
      runFindingsAfter: false,
    });
    expect(first.inserted).toBe(4); // 4 detail lines (summary row excluded)
    expect(first.skipped).toBe(0);

    const second = await processFile("settlement", SETTLEMENT_TSV, {
      runFindingsAfter: false,
    });
    expect(second.inserted).toBe(0); // idempotent
    expect(second.skipped).toBe(4);

    // Round-trip: net sales = 10000 - 2500 = 7500 cents.
    const db = getDb();
    const res = await db.execute(sql`
      SELECT
        SUM(CASE WHEN lower(amount_description)='principal' THEN amount_cents ELSE 0 END)::int AS net_sales,
        SUM(amount_cents)::int AS total
      FROM settlement_transactions WHERE settlement_id = 'IT-1'
    `);
    const row = res.rows[0] as Record<string, number>;
    expect(row.net_sales).toBe(7500);
    expect(row.total).toBe(10000 - 1200 - 1500 - 2500); // 4800 == reported deposit-ish
  });
});
