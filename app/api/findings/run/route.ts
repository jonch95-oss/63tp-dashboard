import { NextResponse } from "next/server";
import { runFindings } from "@/lib/findings/run";

export const runtime = "nodejs";

// Manual trigger to re-run the findings engine (Settings page / debugging).
export async function POST() {
  try {
    const result = await runFindings();
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
