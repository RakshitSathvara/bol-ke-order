import { NextResponse } from "next/server";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { shopErrorResponse } from "@/lib/shop/http";
import { listCatalogue } from "@/lib/shop/store";

export const maxDuration = 15;

/**
 * GET /api/store/catalogue -> { items }
 * The distributor's catalogue as this shop sees it: prices are read only, and
 * each item lists the names it answers to, including this shop's own words.
 */
export async function GET() {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  try {
    return NextResponse.json({ items: await listCatalogue(scope) });
  } catch (error) {
    return shopErrorResponse(error);
  }
}
