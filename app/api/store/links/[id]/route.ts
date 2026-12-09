import { NextResponse } from "next/server";
import { notInDemo, storeScope, unauthorized } from "@/lib/auth/guard";
import { shopAnswers, shopLinks } from "@/lib/links/store";
import { UUID } from "@/lib/orders/http";
import { linkAnswer, readJson, shopErrorResponse } from "@/lib/shop/http";

export const maxDuration = 10;

/**
 * PATCH /api/store/links/:distributorId { action: "accept" | "decline" }
 * -> { links, available, requests }: answers a distributor that asked this
 * shop. A yes links the two at once, since both have now agreed.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  if (scope.demo) return notInDemo();
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "invalid_distributor_id" }, { status: 400 });
  const yes = linkAnswer(await readJson(request));
  if (yes === null) return NextResponse.json({ error: "invalid_field", field: "action" }, { status: 400 });
  try {
    await shopAnswers(scope.shopId, id, yes);
    return NextResponse.json(await shopLinks(scope.shopId));
  } catch (error) {
    return shopErrorResponse(error);
  }
}
