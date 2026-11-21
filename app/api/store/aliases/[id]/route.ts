import { NextResponse } from "next/server";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { UUID } from "@/lib/orders/http";
import { shopErrorResponse } from "@/lib/shop/http";
import { removeAlias } from "@/lib/shop/store";

export const maxDuration = 10;

/**
 * DELETE /api/store/aliases/:id -> { item }
 * Removes one of this shop's own words (added by hand or learned from an
 * answer). Names that came with the catalogue cannot be removed.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  const { id } = await params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "invalid_alias_id" }, { status: 400 });
  }
  try {
    return NextResponse.json({ item: await removeAlias(scope, id) });
  } catch (error) {
    return shopErrorResponse(error);
  }
}
