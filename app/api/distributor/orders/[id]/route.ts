import { NextResponse } from "next/server";
import { distributorScope, unauthorized } from "@/lib/auth/guard";
import { getOrder } from "@/lib/distributor/store";
import { UUID } from "@/lib/orders/http";
import { shopErrorResponse } from "@/lib/shop/http";

export const maxDuration = 10;

/** GET /api/distributor/orders/:id -> { order } with its lines priced from the catalogue. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  const { id } = await params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "invalid_order_id" }, { status: 400 });
  }
  try {
    return NextResponse.json({ order: await getOrder(scope, id) });
  } catch (error) {
    return shopErrorResponse(error);
  }
}
