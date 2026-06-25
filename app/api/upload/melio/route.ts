import { makeUploadRoute } from "@/lib/upload/route-factory";

// PHASE 1 STUB: stores the Melio CSV in Vercel Blob; reconciliation parsing is
// deferred to Phase 3 (cash-basis view). The route contract is final.
export const runtime = "nodejs";
export const maxDuration = 30;

export const POST = makeUploadRoute("melio");
