import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  serial,
  date,
  index,
} from "drizzle-orm/pg-core";

// MSKU is the canonical primary key for SKU identity (my seller SKU).
// ASIN and FNSKU are reference fields — one ASIN can map to many MSKUs.
export const skus = pgTable("skus", {
  msku: text("msku").primaryKey(),
  asin: text("asin"),
  fnsku: text("fnsku"),
  product_name: text("product_name"),
  brand: text("brand"),
  po_source: text("po_source"),
  active: boolean("active").default(true),
  notes: text("notes"),
  created_at: timestamp("created_at").defaultNow(),
});

// Landed cost components are tracked separately for traceability.
// landed_cost_cents = product + prep + inbound + melio_fee.
// Most-recent effective_date <= sale date wins (see index).
export const landedCosts = pgTable(
  "landed_costs",
  {
    id: serial("id").primaryKey(),
    msku: text("msku")
      .references(() => skus.msku)
      .notNull(),
    effective_date: date("effective_date").notNull(),
    product_cost_cents: integer("product_cost_cents").notNull(),
    prep_cost_cents: integer("prep_cost_cents").default(0),
    inbound_cost_cents: integer("inbound_cost_cents").default(0),
    melio_fee_cents: integer("melio_fee_cents").default(0),
    landed_cost_cents: integer("landed_cost_cents").notNull(),
    notes: text("notes"),
    created_at: timestamp("created_at").defaultNow(),
  },
  (t) => ({
    // Pick the most recent cost for any given sale date.
    mskuEffectiveIdx: index("landed_costs_msku_effective_idx").on(
      t.msku,
      t.effective_date.desc(),
    ),
  }),
);
