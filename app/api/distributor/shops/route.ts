import { NextResponse } from "next/server";
import { distributorScope, notInDemo, unauthorized } from "@/lib/auth/guard";
import { addShop, listShops } from "@/lib/distributor/store";
import { readJson, shopErrorResponse } from "@/lib/shop/http";
import { checkNewShop } from "@/lib/shop/validate";

export const maxDuration = 15;

/** GET /api/distributor/shops -> { shops, invites }: linked, asking and asked shops, and invitations. */
export async function GET() {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  try {
    return NextResponse.json(await listShops(scope));
  } catch (error) {
    return shopErrorResponse(error);
  }
}

/**
 * POST /api/distributor/shops { shop_name, owner_phone } -> { shops, invites }
 * "Add a shop": a request to a shop that is with us, otherwise an invitation
 * kept until that number signs up. Nothing is sent to the number. Not in the
 * demo, where everyone would see the numbers typed.
 */
export async function POST(request: Request) {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  if (scope.demo) return notInDemo();
  const shop = checkNewShop(await readJson(request));
  if (!shop.ok) {
    return NextResponse.json({ error: "invalid_field", field: shop.field }, { status: 400 });
  }
  try {
    return NextResponse.json(await addShop(scope, shop.value));
  } catch (error) {
    return shopErrorResponse(error);
  }
}
