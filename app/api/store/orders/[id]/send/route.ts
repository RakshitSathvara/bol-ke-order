import { NextResponse } from "next/server";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { UUID, orderErrorResponse } from "@/lib/orders/http";
import { ensureDraft, getOrder, placeOrder } from "@/lib/orders/store";

export const maxDuration = 10;

/**
 * POST /api/store/orders/:id/send -> { sent, draft }
 * Places the order with the distributor, where it appears in their inbox at
 * once, and opens the next draft. 409 not_ready while the order is empty or a
 * question is still open.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  const { id } = await params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "invalid_order_id" }, { status: 400 });
  }
  try {
    const sent = await placeOrder(scope.shopId, id);
    const draft = await getOrder(scope.shopId, await ensureDraft(scope.shopId));
    return NextResponse.json({ sent, draft });
  } catch (error) {
    return orderErrorResponse(error);
  }
}
