import { NextResponse } from "next/server";
import { distributorScope, unauthorized } from "@/lib/auth/guard";
import { updateItem } from "@/lib/distributor/store";
import { UUID } from "@/lib/orders/http";
import { readJson, shopErrorResponse } from "@/lib/shop/http";
import { checkItem } from "@/lib/shop/validate";

export const maxDuration = 10;

/** PATCH /api/distributor/catalogue/:id { any item field } -> { item } */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  const { id } = await params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "invalid_item_id" }, { status: 400 });
  }
  const checked = checkItem(await readJson(request), false);
  if (!checked.ok) {
    return NextResponse.json({ error: "invalid_field", field: checked.field }, { status: 400 });
  }
  try {
    return NextResponse.json({ item: await updateItem(scope, id, checked.value) });
  } catch (error) {
    return shopErrorResponse(error);
  }
}
