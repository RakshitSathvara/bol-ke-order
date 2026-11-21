import { NextResponse } from "next/server";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { shopErrorResponse } from "@/lib/shop/http";
import { speedStats } from "@/lib/shop/stats";
import { listActivity } from "@/lib/shop/store";

export const maxDuration = 10;

/** GET /api/store/activity -> { rows, stats }: recent utterances and how fast they were. */
export async function GET() {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  try {
    const rows = await listActivity(scope, 100);
    return NextResponse.json({ rows, stats: speedStats(rows) });
  } catch (error) {
    return shopErrorResponse(error);
  }
}
