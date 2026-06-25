import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { getSkuMetrics } from "@/lib/metrics/skus";
import { formatCents } from "@/lib/money";
import type { FindingCandidate, FindingRule } from "./types";

/**
 * Phase 1 findings rules — deterministic only (no LLM). Each rule returns
 * candidate findings; the runner dedupes and persists them. Thresholds are
 * taken verbatim from the brief.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Average daily net sales over the last N days, per MSKU. */
async function avgDailyNetSales(days: number): Promise<Map<string, number>> {
  const db = getDb();
  const since = new Date(Date.now() - days * DAY_MS).toISOString();
  const res = await db.execute(sql`
    SELECT msku,
      SUM(CASE WHEN lower(transaction_type) = 'order' AND lower(amount_description) = 'principal' THEN quantity
               WHEN lower(transaction_type) = 'refund' AND lower(amount_description) = 'principal' THEN -abs(quantity)
               ELSE 0 END)::float / ${days} AS avg_daily
    FROM settlement_transactions
    WHERE msku IS NOT NULL AND posted_date >= ${since}
    GROUP BY msku
  `);
  const out = new Map<string, number>();
  for (const r of res.rows as Record<string, unknown>[]) {
    out.set(String(r.msku), Number(r.avg_daily ?? 0));
  }
  return out;
}

// 1. restock_urgent — sellable < 10 AND avg daily sales (30d) > 1.
//    critical if days_of_supply < 7, high if < 14.
const restockUrgent: FindingRule = {
  name: "restock_urgent",
  detect: async () => {
    const [metrics, avg30] = await Promise.all([
      getSkuMetrics(),
      avgDailyNetSales(30),
    ]);
    const out: FindingCandidate[] = [];
    for (const m of metrics) {
      const avgDaily = avg30.get(m.msku) ?? 0;
      if (m.units_sellable < 10 && avgDaily > 1) {
        const daysOfSupply = avgDaily > 0 ? m.units_sellable / avgDaily : 0;
        let severity: FindingCandidate["severity"] = "medium";
        if (daysOfSupply < 7) severity = "critical";
        else if (daysOfSupply < 14) severity = "high";
        out.push({
          finding_type: "restock_urgent",
          severity,
          msku: m.msku,
          message: `${m.msku} is low on stock: ${m.units_sellable} sellable, ~${avgDaily.toFixed(1)}/day, ${daysOfSupply.toFixed(1)} days of supply.`,
          context_json: {
            units_sellable: m.units_sellable,
            avg_daily_sales_30d: avgDaily,
            days_of_supply: daysOfSupply,
          },
        });
      }
    }
    return out;
  },
};

// 2. reimbursement_unfiled — Adjustments/VendorReturns loss events without a
//    matching reimbursement within 30 days. high if cumulative loss > $100.
const reimbursementUnfiled: FindingRule = {
  name: "reimbursement_unfiled",
  detect: async () => {
    const db = getDb();
    const res = await db.execute(sql`
      WITH losses AS (
        SELECT il.msku,
               SUM(abs(il.quantity)) AS lost_units
        FROM inventory_ledger il
        WHERE il.event_type IN ('Adjustments', 'VendorReturns')
          AND il.quantity < 0
          AND NOT EXISTS (
            SELECT 1 FROM reimbursements r
            WHERE r.msku = il.msku
              AND r.approval_date IS NOT NULL
              AND r.approval_date >= il.event_date
              AND r.approval_date <= (il.event_date::date + INTERVAL '30 days')
          )
        GROUP BY il.msku
      ),
      cost AS (
        SELECT DISTINCT ON (msku) msku, landed_cost_cents
        FROM landed_costs ORDER BY msku, effective_date DESC
      )
      SELECT l.msku, l.lost_units,
             l.lost_units * COALESCE(c.landed_cost_cents, 0) AS loss_value_cents
      FROM losses l
      LEFT JOIN cost c ON c.msku = l.msku
      WHERE l.lost_units > 0
    `);
    const out: FindingCandidate[] = [];
    for (const r of res.rows as Record<string, unknown>[]) {
      const lossValue = Number(r.loss_value_cents ?? 0);
      const lostUnits = Number(r.lost_units ?? 0);
      out.push({
        finding_type: "reimbursement_unfiled",
        severity: lossValue > 10000 ? "high" : "medium",
        msku: r.msku ? String(r.msku) : null,
        message: `${r.msku ?? "Unknown SKU"}: ${lostUnits} units lost (Adjustments/VendorReturns) worth ${formatCents(lossValue)} with no matching reimbursement filed within 30 days.`,
        context_json: { lost_units: lostUnits, loss_value_cents: lossValue },
      });
    }
    return out;
  },
};

// 3. po_balance_due — fully_invoiced + balance_due > 0 + delivered > 7 days ago.
const poBalanceDue: FindingRule = {
  name: "po_balance_due",
  detect: async () => {
    const db = getDb();
    const res = await db.execute(sql`
      SELECT id, vendor, po_number, balance_due_cents, delivered_date
      FROM purchase_orders
      WHERE state = 'fully_invoiced'
        AND balance_due_cents > 0
        AND delivered_date IS NOT NULL
        AND delivered_date <= (CURRENT_DATE - INTERVAL '7 days')
    `);
    const out: FindingCandidate[] = [];
    for (const r of res.rows as Record<string, unknown>[]) {
      out.push({
        finding_type: "po_balance_due",
        severity: "high",
        msku: null,
        message: `PO ${r.po_number ?? r.id} (${r.vendor}) has a balance due of ${formatCents(Number(r.balance_due_cents ?? 0))}, delivered ${r.delivered_date} (>7 days ago).`,
        context_json: {
          po_id: Number(r.id),
          vendor: r.vendor,
          balance_due_cents: Number(r.balance_due_cents ?? 0),
          delivered_date: r.delivered_date,
        },
        dedupeKey: `po_balance_due:${r.id}`,
      });
    }
    return out;
  },
};

// 4. inventory_shortage_vendor — POs where received_fba < invoiced * 0.95.
const inventoryShortageVendor: FindingRule = {
  name: "inventory_shortage_vendor",
  detect: async () => {
    const db = getDb();
    const res = await db.execute(sql`
      SELECT po.id, po.vendor, po.po_number,
             SUM(COALESCE(li.units_invoiced, li.units_ordered)) AS invoiced,
             SUM(COALESCE(li.units_received_fba, 0)) AS received
      FROM purchase_orders po
      JOIN po_line_items li ON li.po_id = po.id
      WHERE po.state IN ('received_at_fba', 'closed')
      GROUP BY po.id, po.vendor, po.po_number
      HAVING SUM(COALESCE(li.units_received_fba, 0))
             < SUM(COALESCE(li.units_invoiced, li.units_ordered)) * 0.95
    `);
    const out: FindingCandidate[] = [];
    for (const r of res.rows as Record<string, unknown>[]) {
      const invoiced = Number(r.invoiced ?? 0);
      const received = Number(r.received ?? 0);
      out.push({
        finding_type: "inventory_shortage_vendor",
        severity: "high",
        msku: null,
        message: `PO ${r.po_number ?? r.id} (${r.vendor}) short: received ${received} of ${invoiced} invoiced units (${((received / Math.max(invoiced, 1)) * 100).toFixed(0)}%).`,
        context_json: {
          po_id: Number(r.id),
          units_invoiced: invoiced,
          units_received_fba: received,
        },
        dedupeKey: `inventory_shortage_vendor:${r.id}`,
      });
    }
    return out;
  },
};

// 5. anomalous_refund_rate — last_7d_refund_rate > 2x lifetime_refund_rate.
const anomalousRefundRate: FindingRule = {
  name: "anomalous_refund_rate",
  detect: async () => {
    const db = getDb();
    const since = new Date(Date.now() - 7 * DAY_MS).toISOString();
    const res = await db.execute(sql`
      WITH lifetime AS (
        SELECT msku,
          SUM(CASE WHEN lower(transaction_type)='order' AND lower(amount_description)='principal' THEN quantity ELSE 0 END) AS gross,
          SUM(CASE WHEN lower(transaction_type)='refund' AND lower(amount_description)='principal' THEN abs(quantity) ELSE 0 END) AS refunded
        FROM settlement_transactions WHERE msku IS NOT NULL GROUP BY msku
      ),
      recent AS (
        SELECT msku,
          SUM(CASE WHEN lower(transaction_type)='order' AND lower(amount_description)='principal' THEN quantity ELSE 0 END) AS gross,
          SUM(CASE WHEN lower(transaction_type)='refund' AND lower(amount_description)='principal' THEN abs(quantity) ELSE 0 END) AS refunded
        FROM settlement_transactions
        WHERE msku IS NOT NULL AND posted_date >= ${since}
        GROUP BY msku
      )
      SELECT l.msku,
        l.gross AS lifetime_gross, l.refunded AS lifetime_refunded,
        r.gross AS recent_gross, r.refunded AS recent_refunded
      FROM lifetime l JOIN recent r ON r.msku = l.msku
      WHERE l.gross > 0 AND r.gross > 0
    `);
    const out: FindingCandidate[] = [];
    for (const row of res.rows as Record<string, unknown>[]) {
      const lifeGross = Number(row.lifetime_gross ?? 0);
      const lifeRef = Number(row.lifetime_refunded ?? 0);
      const recGross = Number(row.recent_gross ?? 0);
      const recRef = Number(row.recent_refunded ?? 0);
      const lifeRate = lifeGross > 0 ? lifeRef / lifeGross : 0;
      const recRate = recGross > 0 ? recRef / recGross : 0;
      // Require a meaningful lifetime baseline and at least 1 recent refund.
      if (lifeRate > 0 && recRef >= 1 && recRate > 2 * lifeRate) {
        out.push({
          finding_type: "anomalous_refund_rate",
          severity: "medium",
          msku: String(row.msku),
          message: `${row.msku} refund rate spiked: last 7d ${(recRate * 100).toFixed(1)}% vs lifetime ${(lifeRate * 100).toFixed(1)}%.`,
          context_json: {
            recent_refund_rate: recRate,
            lifetime_refund_rate: lifeRate,
            recent_refunded: recRef,
          },
        });
      }
    }
    return out;
  },
};

export const rules: FindingRule[] = [
  restockUrgent,
  reimbursementUnfiled,
  poBalanceDue,
  inventoryShortageVendor,
  anomalousRefundRate,
];
