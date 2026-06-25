CREATE TABLE "landed_costs" (
	"id" serial PRIMARY KEY NOT NULL,
	"msku" text NOT NULL,
	"effective_date" date NOT NULL,
	"product_cost_cents" integer NOT NULL,
	"prep_cost_cents" integer DEFAULT 0,
	"inbound_cost_cents" integer DEFAULT 0,
	"melio_fee_cents" integer DEFAULT 0,
	"landed_cost_cents" integer NOT NULL,
	"notes" text,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "skus" (
	"msku" text PRIMARY KEY NOT NULL,
	"asin" text,
	"fnsku" text,
	"product_name" text,
	"brand" text,
	"po_source" text,
	"active" boolean DEFAULT true,
	"notes" text,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "po_line_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"po_id" integer NOT NULL,
	"msku" text,
	"description" text,
	"units_ordered" integer NOT NULL,
	"units_invoiced" integer,
	"units_received_fba" integer DEFAULT 0,
	"unit_price_cents" integer NOT NULL,
	"line_total_cents" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchase_orders" (
	"id" serial PRIMARY KEY NOT NULL,
	"vendor" text NOT NULL,
	"po_number" text,
	"state" text NOT NULL,
	"ordered_date" date,
	"delivered_date" date,
	"currency" text DEFAULT 'USD',
	"total_cents" integer NOT NULL,
	"total_usd_cents" integer NOT NULL,
	"fx_rate" numeric(10, 6),
	"deposit_paid_cents" integer DEFAULT 0,
	"balance_due_cents" integer DEFAULT 0,
	"notes" text,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "settlement_transactions" (
	"id" text PRIMARY KEY NOT NULL,
	"settlement_id" text NOT NULL,
	"posted_date" timestamp NOT NULL,
	"transaction_type" text,
	"amount_type" text,
	"amount_description" text,
	"msku" text,
	"order_id" text,
	"amount_cents" integer NOT NULL,
	"quantity" integer DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE "settlements" (
	"settlement_id" text PRIMARY KEY NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"deposit_date" date,
	"deposit_amount_cents" integer,
	"raw_file_url" text,
	"ingested_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "fba_inventory_snapshots" (
	"id" serial PRIMARY KEY NOT NULL,
	"snapshot_date" date NOT NULL,
	"msku" text,
	"asin" text,
	"condition_type" text,
	"quantity" integer NOT NULL,
	CONSTRAINT "fba_inventory_snapshot_unique" UNIQUE("snapshot_date","msku","condition_type")
);
--> statement-breakpoint
CREATE TABLE "inventory_ledger" (
	"id" text PRIMARY KEY NOT NULL,
	"event_date" date NOT NULL,
	"msku" text,
	"asin" text,
	"event_type" text,
	"reference_id" text,
	"quantity" integer NOT NULL,
	"fulfillment_center" text,
	"disposition" text,
	"reason" text
);
--> statement-breakpoint
CREATE TABLE "reimbursements" (
	"reimbursement_id" text PRIMARY KEY NOT NULL,
	"approval_date" date,
	"case_id" text,
	"order_id" text,
	"reason" text,
	"msku" text,
	"asin" text,
	"amount_cents" integer NOT NULL,
	"quantity_reimbursed_cash" integer DEFAULT 0,
	"quantity_reimbursed_inventory" integer DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE "findings" (
	"id" serial PRIMARY KEY NOT NULL,
	"finding_type" text NOT NULL,
	"severity" text NOT NULL,
	"msku" text,
	"message" text NOT NULL,
	"context_json" jsonb,
	"detected_at" timestamp DEFAULT now(),
	"status" text DEFAULT 'open',
	"resolved_at" timestamp,
	"resolved_notes" text
);
--> statement-breakpoint
CREATE TABLE "uploaded_files" (
	"id" serial PRIMARY KEY NOT NULL,
	"file_type" text NOT NULL,
	"original_filename" text,
	"blob_url" text NOT NULL,
	"uploaded_at" timestamp DEFAULT now(),
	"uploaded_by" text,
	"parsed_at" timestamp,
	"parse_status" text DEFAULT 'pending',
	"parse_error" text,
	"rows_inserted" integer,
	"rows_skipped_duplicates" integer
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"table_name" text NOT NULL,
	"record_id" text NOT NULL,
	"action" text,
	"field_name" text,
	"old_value" text,
	"new_value" text,
	"source" text,
	"source_ref" text,
	"changed_at" timestamp DEFAULT now(),
	"changed_by" text
);
--> statement-breakpoint
ALTER TABLE "landed_costs" ADD CONSTRAINT "landed_costs_msku_skus_msku_fk" FOREIGN KEY ("msku") REFERENCES "public"."skus"("msku") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "po_line_items" ADD CONSTRAINT "po_line_items_po_id_purchase_orders_id_fk" FOREIGN KEY ("po_id") REFERENCES "public"."purchase_orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "po_line_items" ADD CONSTRAINT "po_line_items_msku_skus_msku_fk" FOREIGN KEY ("msku") REFERENCES "public"."skus"("msku") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_transactions" ADD CONSTRAINT "settlement_transactions_settlement_id_settlements_settlement_id_fk" FOREIGN KEY ("settlement_id") REFERENCES "public"."settlements"("settlement_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "landed_costs_msku_effective_idx" ON "landed_costs" USING btree ("msku","effective_date" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "po_line_items_po_idx" ON "po_line_items" USING btree ("po_id");--> statement-breakpoint
CREATE INDEX "po_line_items_msku_idx" ON "po_line_items" USING btree ("msku");--> statement-breakpoint
CREATE INDEX "purchase_orders_state_idx" ON "purchase_orders" USING btree ("state");--> statement-breakpoint
CREATE INDEX "purchase_orders_vendor_idx" ON "purchase_orders" USING btree ("vendor");--> statement-breakpoint
CREATE INDEX "settlement_tx_msku_posted_idx" ON "settlement_transactions" USING btree ("msku","posted_date");--> statement-breakpoint
CREATE INDEX "settlement_tx_type_desc_idx" ON "settlement_transactions" USING btree ("transaction_type","amount_description");--> statement-breakpoint
CREATE INDEX "settlement_tx_settlement_idx" ON "settlement_transactions" USING btree ("settlement_id");--> statement-breakpoint
CREATE INDEX "fba_inventory_msku_idx" ON "fba_inventory_snapshots" USING btree ("msku");--> statement-breakpoint
CREATE INDEX "inventory_ledger_msku_date_idx" ON "inventory_ledger" USING btree ("msku","event_date");--> statement-breakpoint
CREATE INDEX "inventory_ledger_type_idx" ON "inventory_ledger" USING btree ("event_type");--> statement-breakpoint
CREATE INDEX "reimbursements_msku_idx" ON "reimbursements" USING btree ("msku");--> statement-breakpoint
CREATE INDEX "reimbursements_approval_idx" ON "reimbursements" USING btree ("approval_date");--> statement-breakpoint
CREATE INDEX "findings_status_idx" ON "findings" USING btree ("status");--> statement-breakpoint
CREATE INDEX "findings_type_idx" ON "findings" USING btree ("finding_type");--> statement-breakpoint
CREATE INDEX "uploaded_files_type_idx" ON "uploaded_files" USING btree ("file_type");--> statement-breakpoint
CREATE INDEX "uploaded_files_status_idx" ON "uploaded_files" USING btree ("parse_status");--> statement-breakpoint
CREATE INDEX "audit_log_table_record_idx" ON "audit_log" USING btree ("table_name","record_id");--> statement-breakpoint
CREATE INDEX "audit_log_changed_at_idx" ON "audit_log" USING btree ("changed_at");