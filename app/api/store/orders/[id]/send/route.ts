import { NextResponse } from "next/server";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { UUID, orderErrorResponse } from "@/lib/orders/http";
import { sendOrder } from "@/lib/orders/store";

export const maxDuration = 10;

/**
 * POST /api/store/orders/:id/send { distributor_id? } -> { sent: OrderView[], draft }
 * Places the draft with its distributors: one order each, in each one's inbox
 * at once. With distributor_id ("sirf Sharma ko bhej do") only that
 * distributor's lines go, and the rest stay on the draft. 409 not_ready while
 * what would be sent is empty, has an open question, or has a line whose
 * distributor is still being asked.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  const { id } = await params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "invalid_order_id" }, { status: 400 });
  }
  const body = (await request.json().catch(() => null)) as { distributor_id?: unknown } | null;
  const only = body?.distributor_id ?? null;
  if (only !== null && (typeof only !== "string" || !UUID.test(only))) {
    return NextResponse.json({ error: "invalid_distributor" }, { status: 400 });
  }
  try {
    return NextResponse.json(await sendOrder(scope.shopId, id, only));
  } catch (error) {
    return orderErrorResponse(error);
  }
}
