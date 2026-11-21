import { NextResponse } from "next/server";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { UUID } from "@/lib/orders/http";
import { readJson, shopErrorResponse } from "@/lib/shop/http";
import { addAlias } from "@/lib/shop/store";
import { checkAlias } from "@/lib/shop/validate";

export const maxDuration = 10;

/**
 * POST /api/store/catalogue/:id/aliases { alias } -> { item }
 * Adds a name this shop uses for the product, so its speech matches it.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  const { id } = await params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "invalid_item_id" }, { status: 400 });
  }
  const alias = checkAlias(((await readJson(request)) as { alias?: unknown } | null)?.alias);
  if (!alias) {
    return NextResponse.json({ error: "invalid_field", field: "alias" }, { status: 400 });
  }
  try {
    return NextResponse.json({ item: await addAlias(scope, id, alias) });
  } catch (error) {
    return shopErrorResponse(error);
  }
}
