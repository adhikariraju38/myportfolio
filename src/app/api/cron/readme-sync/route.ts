import type { NextRequest } from "next/server";
import { errorResponse, hasBearerSecret, successResponse } from "@/lib/api-helpers";
import { syncReadme } from "@/lib/profile/sync";

export const dynamic = "force-dynamic";

/** Daily safety net (see vercel.json): retries a README sync that failed after a save. */
export async function GET(req: NextRequest): Promise<Response> {
  if (!hasBearerSecret(req, process.env.CRON_SECRET)) return errorResponse("Unauthorized", 401);
  const result = await syncReadme();
  return result === "failed" ? errorResponse("Sync failed", 502) : successResponse({ result });
}
