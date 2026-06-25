import { makeUploadRoute } from "@/lib/upload/route-factory";

export const runtime = "nodejs";
export const maxDuration = 60;

export const POST = makeUploadRoute("inventory-ledger");
