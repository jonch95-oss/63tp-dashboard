import {
  pgTable,
  text,
  integer,
  serial,
  date,
  index,
  unique,
} from "drizzle-orm/pg-core";

// Detailed inventory ledger events. Primary key is a deterministic hash of
// (event_date + msku + event_type + reference_id + quantity) for idempotency.
export const inventoryLedger = pgTable(
  "inventory_ledger",
  {
    id: text("id").primaryKey(),
    event_date: date("event_date").notNull(),
    msku: text("msku"),
    asin: text("asin"),
    event_type: text("event_type"), // Receipts|Shipments|CustomerReturns|Adjustments|WhseTransfers|VendorReturns
    reference_id: text("reference_id"),
    quantity: integer("quantity").notNull(),
    fulfillment_center: text("fulfillment_center"),
    disposition: text("disposition"),
    reason: text("reason"),
  },
  (t) => ({
    mskuDateIdx: index("inventory_ledger_msku_date_idx").on(
      t.msku,
      t.event_date,
    ),
    typeIdx: index("inventory_ledger_type_idx").on(t.event_type),
  }),
);

export const fbaInventorySnapshots = pgTable(
  "fba_inventory_snapshots",
  {
    id: serial("id").primaryKey(),
    snapshot_date: date("snapshot_date").notNull(),
    msku: text("msku"),
    asin: text("asin"),
    condition_type: text("condition_type"),
    quantity: integer("quantity").notNull(),
  },
  (t) => ({
    uniqueSnapshot: unique("fba_inventory_snapshot_unique").on(
      t.snapshot_date,
      t.msku,
      t.condition_type,
    ),
    mskuIdx: index("fba_inventory_msku_idx").on(t.msku),
  }),
);

export const reimbursements = pgTable(
  "reimbursements",
  {
    reimbursement_id: text("reimbursement_id").primaryKey(),
    approval_date: date("approval_date"),
    case_id: text("case_id"),
    order_id: text("order_id"),
    reason: text("reason"),
    msku: text("msku"),
    asin: text("asin"),
    amount_cents: integer("amount_cents").notNull(),
    quantity_reimbursed_cash: integer("quantity_reimbursed_cash").default(0),
    quantity_reimbursed_inventory: integer(
      "quantity_reimbursed_inventory",
    ).default(0),
  },
  (t) => ({
    mskuIdx: index("reimbursements_msku_idx").on(t.msku),
    approvalIdx: index("reimbursements_approval_idx").on(t.approval_date),
  }),
);
