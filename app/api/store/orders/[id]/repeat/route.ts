import { NextResponse } from "next/server";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { UUID, orderErrorResponse } from "@/lib/orders/http";
import { repeatOrder } from "@/lib/orders/store";

export const maxDuration = 10;

/**
 * POST /api/store/orders/:id/repeat -> { order }
 * Copies a past order's lines into the open draft, replacing what is there.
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
    return NextResponse.json({ order: await repeatOrder(scope.shopId, id) });
  } catch (error) {
    return orderErrorResponse(error);
  }
}
