import { NextResponse } from "next/server";
import { distributorScope, unauthorized } from "@/lib/auth/guard";
import { listOrders } from "@/lib/distributor/store";
import { shopErrorResponse } from "@/lib/shop/http";

export const maxDuration = 10;

/** GET /api/distributor/orders -> { orders } placed with this distributor, newest first. */
export async function GET() {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  try {
    return NextResponse.json({ orders: await listOrders(scope) });
  } catch (error) {
    return shopErrorResponse(error);
  }
}
