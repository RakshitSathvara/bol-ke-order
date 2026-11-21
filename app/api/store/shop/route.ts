import { NextResponse } from "next/server";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { readJson, shopErrorResponse } from "@/lib/shop/http";
import { getShop, updateShop } from "@/lib/shop/store";
import { checkShopPatch } from "@/lib/shop/validate";

export const maxDuration = 10;

/** GET /api/store/shop -> the shop, its distributor (read only) and service status. */
export async function GET() {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  try {
    return NextResponse.json(await getShop(scope));
  } catch (error) {
    return shopErrorResponse(error);
  }
}

/** PATCH /api/store/shop { shop_name?, owner_phone? } -> the updated shop. */
export async function PATCH(request: Request) {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  const checked = checkShopPatch(await readJson(request));
  if (!checked.ok) {
    return NextResponse.json({ error: "invalid_field", field: checked.field }, { status: 400 });
  }
  try {
    return NextResponse.json(await updateShop(scope, checked.value));
  } catch (error) {
    return shopErrorResponse(error);
  }
}
