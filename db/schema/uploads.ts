import {
  pgTable,
  text,
  integer,
  serial,
  timestamp,
  index,
} from "drizzle-orm/pg-core";

export const UPLOAD_FILE_TYPES = [
  "settlement",
  "inventory-ledger",
  "fba-inventory",
  "reimbursements",
  "po-invoice",
  "melio",
] as const;
export type UploadFileType = (typeof UPLOAD_FILE_TYPES)[number];

export const PARSE_STATUSES = [
  "pending",
  "parsing",
  "parsed",
  "error",
  "stub",
] as const;
export type ParseStatus = (typeof PARSE_STATUSES)[number];

export const uploadedFiles = pgTable(
  "uploaded_files",
  {
    id: serial("id").primaryKey(),
    file_type: text("file_type").notNull(),
    original_filename: text("original_filename"),
    blob_url: text("blob_url").notNull(),
    uploaded_at: timestamp("uploaded_at").defaultNow(),
    uploaded_by: text("uploaded_by"),
    parsed_at: timestamp("parsed_at"),
    parse_status: text("parse_status").default("pending"),
    parse_error: text("parse_error"),
    rows_inserted: integer("rows_inserted"),
    rows_skipped_duplicates: integer("rows_skipped_duplicates"),
  },
  (t) => ({
    typeIdx: index("uploaded_files_type_idx").on(t.file_type),
    statusIdx: index("uploaded_files_status_idx").on(t.parse_status),
  }),
);
