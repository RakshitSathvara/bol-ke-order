import { NextResponse } from "next/server";
import { distributorScope, unauthorized } from "@/lib/auth/guard";
import { checkPassword } from "@/lib/auth/validate";
import { resetShopPassword } from "@/lib/distributor/store";
import { UUID } from "@/lib/orders/http";
import { readJson, shopErrorResponse } from "@/lib/shop/http";

export const maxDuration = 10;

/**
 * POST /api/distributor/shops/:id/password { password } -> { ok }
 * Sets a new password for one of this distributor's shops, for when the owner
 * has forgotten it or is locked out.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  const { id } = await params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "invalid_shop_id" }, { status: 400 });
  }
  const password = checkPassword(((await readJson(request)) as { password?: unknown } | null)?.password);
  if (!password) {
    return NextResponse.json({ error: "invalid_field", field: "password" }, { status: 400 });
  }
  try {
    await resetShopPassword(scope, id, password);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return shopErrorResponse(error);
  }
}
