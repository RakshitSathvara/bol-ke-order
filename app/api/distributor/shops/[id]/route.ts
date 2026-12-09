import { NextResponse } from "next/server";
import { distributorScope, unauthorized } from "@/lib/auth/guard";
import { answerShop } from "@/lib/distributor/store";
import { UUID } from "@/lib/orders/http";
import { linkAnswer, readJson, shopErrorResponse } from "@/lib/shop/http";

export const maxDuration = 10;

/**
 * PATCH /api/distributor/shops/:id { action: "accept" | "decline" } -> { shops, invites }
 * Answers a shop that asked this distributor. The demo's distributors can
 * answer too, so one person can show the whole path (Plan 04, decision 5).
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "invalid_shop_id" }, { status: 400 });
  const yes = linkAnswer(await readJson(request));
  if (yes === null) return NextResponse.json({ error: "invalid_field", field: "action" }, { status: 400 });
  try {
    return NextResponse.json(await answerShop(scope, id, yes));
  } catch (error) {
    return shopErrorResponse(error);
  }
}
