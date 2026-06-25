import {
  pgTable,
  text,
  serial,
  timestamp,
  index,
} from "drizzle-orm/pg-core";

// Every insert/update to a financial table writes here. Defensive accounting:
// we keep old_value/new_value, the source file, and when it changed.
export const auditLog = pgTable(
  "audit_log",
  {
    id: serial("id").primaryKey(),
    table_name: text("table_name").notNull(),
    record_id: text("record_id").notNull(),
    action: text("action"), // insert|update|delete|state_transition
    field_name: text("field_name"),
    old_value: text("old_value"),
    new_value: text("new_value"),
    source: text("source"), // e.g. upload:settlement, manual, findings-engine
    source_ref: text("source_ref"), // e.g. blob url or uploaded_files.id
    changed_at: timestamp("changed_at").defaultNow(),
    changed_by: text("changed_by"),
  },
  (t) => ({
    tableRecordIdx: index("audit_log_table_record_idx").on(
      t.table_name,
      t.record_id,
    ),
    changedAtIdx: index("audit_log_changed_at_idx").on(t.changed_at),
  }),
);
