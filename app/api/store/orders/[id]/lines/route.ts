import { NextResponse } from "next/server";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { UUID, orderErrorResponse } from "@/lib/orders/http";
import { saveLines } from "@/lib/orders/store";

export const maxDuration = 10;

/**
 * PUT /api/store/orders/:id/lines { lines } -> { order }
 * Replaces the draft order's lines. Every line is re-checked in code, and the
 * estimated total and the change against the last order are recomputed here.
 */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  const { id } = await params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "invalid_order_id" }, { status: 400 });
  }
  let body: { lines?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  try {
    return NextResponse.json({ order: await saveLines(scope.shopId, id, body.lines) });
  } catch (error) {
    return orderErrorResponse(error);
  }
}
