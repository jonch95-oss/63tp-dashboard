import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DbError } from "@/components/db-error";
import { Money } from "@/components/ui/table";
import { safeQuery } from "@/lib/safe";
import { getKpis, getRecentChanges } from "@/lib/metrics/overview";
import { getDb } from "@/db/client";
import { findings } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [changesRes, kpisRes, criticalRes] = await Promise.all([
    safeQuery(getRecentChanges),
    safeQuery(getKpis),
    safeQuery(async () =>
      getDb()
        .select()
        .from(findings)
        .where(and(eq(findings.status, "open"), eq(findings.severity, "critical")))
        .orderBy(desc(findings.detected_at))
        .limit(10),
    ),
  ]);

  if (!changesRes.ok) {
    return <DbError error={changesRes.error} />;
  }
  const changes = changesRes.data;
  const kpis = kpisRes.data;
  const critical = criticalRes.data ?? [];
  const delta7d =
    kpis && kpis.units_sold_prev_7d >= 0
      ? kpis.units_sold_7d - kpis.units_sold_prev_7d
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <Link
          href="/uploads/new"
          className="rounded-md bg-foreground text-background px-3 py-1.5 text-sm font-medium"
        >
          Upload files
        </Link>
      </div>

      {/* 1. What changed in last 24h */}
      <Card>
        <CardHeader>
          <CardTitle>Last 24 hours</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <Stat
            label="New settlements"
            value={`${changes.new_settlements}`}
            sub={<Money cents={changes.new_settlement_deposit_cents} />}
          />
          <Stat
            label="New reimbursements"
            value={`${changes.new_reimbursements}`}
            sub={<Money cents={changes.new_reimbursement_cents} />}
          />
          <Stat
            label="Units sold / returned"
            value={`${changes.units_sold_24h} / ${changes.units_returned_24h}`}
          />
          <Stat label="New invoices" value={`${changes.new_invoices}`} />
        </CardContent>
      </Card>

      {/* 2. Open critical findings */}
      {critical.length > 0 ? (
        <Card className="border-red-300">
          <CardHeader>
            <CardTitle>
              <span className="text-red-700">
                {critical.length} open critical finding
                {critical.length === 1 ? "" : "s"}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {critical.map((f) => (
              <div key={f.id} className="flex items-center gap-2 text-sm">
                <Badge variant="critical">{f.finding_type}</Badge>
                <span>{f.message}</span>
              </div>
            ))}
            <Link href="/findings" className="text-sm text-blue-600 underline">
              View all findings →
            </Link>
          </CardContent>
        </Card>
      ) : null}

      {/* 3. Top KPIs */}
      {kpis ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KpiCard title="Amazon deposits" >
            <Money cents={kpis.amazon_deposits_cents} />
          </KpiCard>
          <KpiCard title="Cash committed (POs)">
            <Money cents={kpis.cash_committed_cents} />
          </KpiCard>
          <KpiCard title="Units sold 7d">
            <span>
              {kpis.units_sold_7d}{" "}
              <span className={delta7d >= 0 ? "text-green-600" : "text-red-600"}>
                ({delta7d >= 0 ? "+" : ""}
                {delta7d})
              </span>
            </span>
          </KpiCard>
          <KpiCard title="Net income MTD">
            <Money cents={kpis.net_income_mtd_cents} />
          </KpiCard>
          <KpiCard title="Sold-out SKUs">{kpis.sold_out_skus}</KpiCard>
          <KpiCard title="Need restock (<10)">{kpis.restock_skus}</KpiCard>
        </div>
      ) : null}

      {/* 4. Quick actions */}
      <Card>
        <CardHeader>
          <CardTitle>Quick actions</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2 text-sm">
          <QuickLink href="/uploads/new" label="Upload new files" />
          <QuickLink href="/findings" label="Review findings" />
          <QuickLink href="/pos/new" label="Manual PO entry" />
          <QuickLink href="/landed-costs" label="Edit landed costs" />
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: React.ReactNode;
}) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
      {sub ? <div className="text-xs">{sub}</div> : null}
    </div>
  );
}

function KpiCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="text-xl font-semibold tabular-nums">{children}</CardContent>
    </Card>
  );
}

function QuickLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="rounded-md border border-border px-3 py-1.5 hover:bg-muted"
    >
      {label}
    </Link>
  );
}
