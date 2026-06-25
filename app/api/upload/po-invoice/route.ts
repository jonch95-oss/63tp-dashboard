import { makeUploadRoute } from "@/lib/upload/route-factory";

// PHASE 1 STUB: stores the PDF in Vercel Blob and marks it for manual entry.
// Phase 2 will parse vendor invoices via Claude. The route contract is final.
export const runtime = "nodejs";
export const maxDuration = 30;

export const POST = makeUploadRoute("po-invoice");
