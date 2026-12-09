import { NextResponse } from "next/server";
import { notInDemo, storeScope, unauthorized } from "@/lib/auth/guard";
import { shopAsks, shopLinks } from "@/lib/links/store";
import { UUID } from "@/lib/orders/http";
import { readJson, shopErrorResponse } from "@/lib/shop/http";

export const maxDuration = 15;

/** GET /api/store/links -> { links, available, requests }: the shop's distributors in every state. */
export async function GET() {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  try {
    return NextResponse.json(await shopLinks(scope.shopId));
  } catch (error) {
    return shopErrorResponse(error);
  }
}

/**
 * POST /api/store/links { distributor_id } -> { links, available, requests }
 * A tick: a request to that distributor, or a yes when it asked first. Not in
 * the shared demo.
 */
export async function POST(request: Request) {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  if (scope.demo) return notInDemo();
  const body = (await readJson(request)) as { distributor_id?: unknown } | null;
  const distributorId = body?.distributor_id;
  if (typeof distributorId !== "string" || !UUID.test(distributorId)) {
    return NextResponse.json({ error: "invalid_field", field: "distributor_id" }, { status: 400 });
  }
  try {
    await shopAsks(scope.shopId, distributorId);
    return NextResponse.json(await shopLinks(scope.shopId));
  } catch (error) {
    return shopErrorResponse(error);
  }
}
