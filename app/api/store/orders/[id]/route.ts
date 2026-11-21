import { NextResponse } from "next/server";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { UUID, orderErrorResponse } from "@/lib/orders/http";
import { cancelSentOrder, getOrder } from "@/lib/orders/store";

export const maxDuration = 10;

/** GET /api/store/orders/:id -> { order } with saved lines, so a reload resumes. */
export async function GET(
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
    return NextResponse.json({ order: await getOrder(scope.shopId, id) });
  } catch (error) {
    return orderErrorResponse(error);
  }
}

/**
 * DELETE /api/store/orders/:id -> { ok }
 * Takes back an order the distributor has not acted on yet (it is marked
 * cancelled, not erased). Anything else answers 409 not_allowed.
 */
export async function DELETE(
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
    await cancelSentOrder(scope.shopId, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return orderErrorResponse(error);
  }
}
