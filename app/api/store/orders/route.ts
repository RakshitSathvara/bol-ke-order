import { NextResponse } from "next/server";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { ensureDraft, getOrder } from "@/lib/orders/store";
import { shopErrorResponse } from "@/lib/shop/http";
import { listOrders } from "@/lib/shop/store";

export const maxDuration = 10;

/** GET /api/store/orders -> { orders } for the signed-in shop, newest first. */
export async function GET() {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  try {
    return NextResponse.json({ orders: await listOrders(scope) });
  } catch (error) {
    return shopErrorResponse(error);
  }
}

/** POST /api/store/orders -> { order }: the shop's open draft, created if there is none. */
export async function POST() {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  try {
    return NextResponse.json({
      order: await getOrder(scope.shopId, await ensureDraft(scope.shopId)),
    });
  } catch (error) {
    return shopErrorResponse(error);
  }
}
