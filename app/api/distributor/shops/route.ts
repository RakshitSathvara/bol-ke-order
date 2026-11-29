import { NextResponse } from "next/server";
import { distributorScope, unauthorized } from "@/lib/auth/guard";
import { addShop, listShops } from "@/lib/distributor/store";
import { readJson, shopErrorResponse } from "@/lib/shop/http";
import { checkNewShop } from "@/lib/shop/validate";

export const maxDuration = 15;

/** GET /api/distributor/shops -> { shops } with what each has ordered. */
export async function GET() {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  try {
    return NextResponse.json({ shops: await listShops(scope) });
  } catch (error) {
    return shopErrorResponse(error);
  }
}

/** POST /api/distributor/shops { shop_name, owner_phone? } -> { shop }: adds a shop to the list. */
export async function POST(request: Request) {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  const shop = checkNewShop(await readJson(request));
  if (!shop.ok) {
    return NextResponse.json({ error: "invalid_field", field: shop.field }, { status: 400 });
  }
  try {
    return NextResponse.json({ shop: await addShop(scope, shop.value) });
  } catch (error) {
    return shopErrorResponse(error);
  }
}
