import {
  pgTable,
  text,
  integer,
  timestamp,
  serial,
  date,
  numeric,
  index,
} from "drizzle-orm/pg-core";
import { skus } from "./skus";

// Purchase Order state machine (see brief). Kept as a const tuple so callers
// can validate transitions without a DB enum (Phase 1 keeps it flexible).
export const PO_STATES = [
  "sales_order",
  "deposit_invoiced",
  "fully_invoiced",
  "paid",
  "received_at_prep",
  "received_at_fba",
  "closed",
] as const;
export type PoState = (typeof PO_STATES)[number];

export const purchaseOrders = pgTable(
  "purchase_orders",
  {
    id: serial("id").primaryKey(),
    vendor: text("vendor").notNull(),
    po_number: text("po_number"),
    state: text("state").notNull(),
    ordered_date: date("ordered_date"),
    delivered_date: date("delivered_date"),
    currency: text("currency").default("USD"),
    // total_cents is in the PO's native currency; total_usd_cents is the
    // USD-converted figure locked at PO date via fx_rate. Always equal for USD.
    total_cents: integer("total_cents").notNull(),
    total_usd_cents: integer("total_usd_cents").notNull(),
    fx_rate: numeric("fx_rate", { precision: 10, scale: 6 }),
    deposit_paid_cents: integer("deposit_paid_cents").default(0),
    balance_due_cents: integer("balance_due_cents").default(0),
    notes: text("notes"),
    created_at: timestamp("created_at").defaultNow(),
  },
  (t) => ({
    stateIdx: index("purchase_orders_state_idx").on(t.state),
    vendorIdx: index("purchase_orders_vendor_idx").on(t.vendor),
  }),
);

export const poLineItems = pgTable(
  "po_line_items",
  {
    id: serial("id").primaryKey(),
    po_id: integer("po_id")
      .references(() => purchaseOrders.id)
      .notNull(),
    msku: text("msku").references(() => skus.msku),
    description: text("description"),
    // Unit counts are tracked independently — never derived from one another.
    units_ordered: integer("units_ordered").notNull(),
    units_invoiced: integer("units_invoiced"),
    units_received_fba: integer("units_received_fba").default(0),
    unit_price_cents: integer("unit_price_cents").notNull(),
    line_total_cents: integer("line_total_cents").notNull(),
  },
  (t) => ({
    poIdx: index("po_line_items_po_idx").on(t.po_id),
    mskuIdx: index("po_line_items_msku_idx").on(t.msku),
  }),
);
