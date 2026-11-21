import { NextResponse } from "next/server";
import { distributorScope, unauthorized } from "@/lib/auth/guard";
import { addItem, listCatalogue } from "@/lib/distributor/store";
import { readJson, shopErrorResponse } from "@/lib/shop/http";
import { checkItem } from "@/lib/shop/validate";

export const maxDuration = 15;

/** GET /api/distributor/catalogue -> { items } */
export async function GET() {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  try {
    return NextResponse.json({ items: await listCatalogue(scope) });
  } catch (error) {
    return shopErrorResponse(error);
  }
}

/**
 * POST /api/distributor/catalogue { name, unit, mrp, brand?, variant?, pack_size?,
 * case_size?, distributor_item_code? } -> { item }. 409 if the item code is taken.
 */
export async function POST(request: Request) {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  const checked = checkItem(await readJson(request), true);
  if (!checked.ok) {
    return NextResponse.json({ error: "invalid_field", field: checked.field }, { status: 400 });
  }
  try {
    return NextResponse.json({ item: await addItem(scope, checked.value) });
  } catch (error) {
    return shopErrorResponse(error);
  }
}
