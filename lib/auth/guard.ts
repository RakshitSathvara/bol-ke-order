import "server-only";
import { NextResponse } from "next/server";
import { DEMO_DISTRIBUTOR_ID, DEMO_SHOP_ID } from "@/domain/demo";
import type { DistributorScope } from "@/lib/distributor/store";
import type { StoreScope } from "@/lib/shop/store";

/**
 * Who is asking. There is no sign-in: the store site works for the demo shop
 * and the distributor site for its distributor (the ids in domain/demo.ts,
 * which the seed loads).
 *
 * Every route still asks for its scope and answers 401 without one, so a real
 * sign-in can come back here without changing the routes.
 */

/** The shop the store site works for, in the shape the store's data layer takes. */
export async function storeScope(): Promise<StoreScope | null> {
  return { shopId: DEMO_SHOP_ID, distributorId: DEMO_DISTRIBUTOR_ID };
}

/** The distributor the distributor site works for. */
export async function distributorScope(): Promise<DistributorScope | null> {
  return { distributorId: DEMO_DISTRIBUTOR_ID };
}

export function unauthorized(): NextResponse {
  return NextResponse.json({ error: "unauthorized" }, { status: 401 });
}
