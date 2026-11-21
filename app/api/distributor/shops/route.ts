import { NextResponse } from "next/server";
import { distributorScope, unauthorized } from "@/lib/auth/guard";
import { checkLoginId, checkPassword } from "@/lib/auth/validate";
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

/**
 * POST /api/distributor/shops { shop_name, owner_phone?, login_id, password } -> { shop }
 * Adds a shop and the login its owner uses on the store site. 409 conflict if
 * the login id is already taken.
 */
export async function POST(request: Request) {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  const body = (await readJson(request)) as { login_id?: unknown; password?: unknown } | null;
  const shop = checkNewShop(body);
  if (!shop.ok) {
    return NextResponse.json({ error: "invalid_field", field: shop.field }, { status: 400 });
  }
  const loginId = checkLoginId(body?.login_id);
  if (!loginId) {
    return NextResponse.json({ error: "invalid_field", field: "login_id" }, { status: 400 });
  }
  const password = checkPassword(body?.password);
  if (!password) {
    return NextResponse.json({ error: "invalid_field", field: "password" }, { status: 400 });
  }
  try {
    return NextResponse.json({ shop: await addShop(scope, shop.value, loginId, password) });
  } catch (error) {
    return shopErrorResponse(error);
  }
}
