import { NextResponse } from "next/server";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { shopErrorResponse } from "@/lib/shop/http";
import { getOverview } from "@/lib/shop/store";

export const maxDuration = 15;

/** GET /api/store/overview -> everything the store's Home screen shows. */
export async function GET() {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  try {
    return NextResponse.json(await getOverview(scope));
  } catch (error) {
    return shopErrorResponse(error);
  }
}
