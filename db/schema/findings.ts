import {
  pgTable,
  text,
  serial,
  timestamp,
  jsonb,
  index,
} from "drizzle-orm/pg-core";

export const FINDING_SEVERITIES = [
  "critical",
  "high",
  "medium",
  "low",
  "info",
] as const;
export type FindingSeverity = (typeof FINDING_SEVERITIES)[number];

export const FINDING_STATUSES = [
  "open",
  "acknowledged",
  "resolved",
  "dismissed",
] as const;
export type FindingStatus = (typeof FINDING_STATUSES)[number];

export const findings = pgTable(
  "findings",
  {
    id: serial("id").primaryKey(),
    finding_type: text("finding_type").notNull(),
    severity: text("severity").notNull(),
    msku: text("msku"),
    message: text("message").notNull(),
    context_json: jsonb("context_json"),
    detected_at: timestamp("detected_at").defaultNow(),
    status: text("status").default("open"),
    resolved_at: timestamp("resolved_at"),
    resolved_notes: text("resolved_notes"),
  },
  (t) => ({
    statusIdx: index("findings_status_idx").on(t.status),
    typeIdx: index("findings_type_idx").on(t.finding_type),
  }),
);
