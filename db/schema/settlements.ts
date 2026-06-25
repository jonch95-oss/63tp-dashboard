import {
  pgTable,
  text,
  integer,
  timestamp,
  date,
  index,
} from "drizzle-orm/pg-core";

export const settlements = pgTable("settlements", {
  settlement_id: text("settlement_id").primaryKey(),
  start_date: date("start_date").notNull(),
  end_date: date("end_date").notNull(),
  deposit_date: date("deposit_date"),
  deposit_amount_cents: integer("deposit_amount_cents"),
  raw_file_url: text("raw_file_url"),
  ingested_at: timestamp("ingested_at").defaultNow(),
});

// Transaction-level rows. Primary key is a deterministic hash of
// (settlement_id + row_index + posted_date + order_id) so re-ingesting the
// same settlement file is fully idempotent.
//
// SIGN CONVENTION: all deductions (fees, commission, refunds) are stored as
// NEGATIVE cents exactly as Amazon reports them. Subtotals use SUM(). Never
// reconstruct a net via `gross - fee`.
export const settlementTransactions = pgTable(
  "settlement_transactions",
  {
    id: text("id").primaryKey(),
    settlement_id: text("settlement_id")
      .references(() => settlements.settlement_id)
      .notNull(),
    posted_date: timestamp("posted_date").notNull(),
    transaction_type: text("transaction_type"), // Order|Refund|ServiceFee|other-transaction|Adjustment
    amount_type: text("amount_type"),
    amount_description: text("amount_description"),
    msku: text("msku"),
    order_id: text("order_id"),
    amount_cents: integer("amount_cents").notNull(),
    quantity: integer("quantity").default(0),
  },
  (t) => ({
    mskuPostedIdx: index("settlement_tx_msku_posted_idx").on(
      t.msku,
      t.posted_date,
    ),
    typeDescIdx: index("settlement_tx_type_desc_idx").on(
      t.transaction_type,
      t.amount_description,
    ),
    settlementIdx: index("settlement_tx_settlement_idx").on(t.settlement_id),
  }),
);
