import { NextResponse } from "next/server";
import { distributorScope, unauthorized } from "@/lib/auth/guard";
import { getOverview } from "@/lib/distributor/store";
import { shopErrorResponse } from "@/lib/shop/http";

export const maxDuration = 15;

/** GET /api/distributor/overview -> everything the distributor's dashboard shows. */
export async function GET() {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  try {
    return NextResponse.json(await getOverview(scope));
  } catch (error) {
    return shopErrorResponse(error);
  }
}
