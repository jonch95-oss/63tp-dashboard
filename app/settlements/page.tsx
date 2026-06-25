import Link from "next/link";
import { desc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { settlements } from "@/db/schema";
import { safeQuery } from "@/lib/safe";
import { DbError, EmptyState } from "@/components/db-error";
import { Table, THead, TR, TH, TD, Money } from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function SettlementsPage() {
  const res = await safeQuery(async () =>
    getDb().select().from(settlements).orderBy(desc(settlements.end_date)),
  );
  if (!res.ok) return <DbError error={res.error} />;
  const rows = res.data;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Settlements</h1>
      {rows.length === 0 ? (
        <EmptyState message="No settlements yet. Upload a settlement TSV to get started." />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Settlement ID</TH>
              <TH>Period</TH>
              <TH>Deposit date</TH>
              <TH className="text-right">Deposit</TH>
            </TR>
          </THead>
          <tbody>
            {rows.map((s) => (
              <TR key={s.settlement_id}>
                <TD>
                  <Link
                    href={`/settlements/${encodeURIComponent(s.settlement_id)}`}
                    className="text-blue-600 underline"
                  >
                    {s.settlement_id}
                  </Link>
                </TD>
                <TD>
                  {s.start_date} → {s.end_date}
                </TD>
                <TD>{s.deposit_date ?? "—"}</TD>
                <TD className="text-right">
                  <Money cents={s.deposit_amount_cents} />
                </TD>
              </TR>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
