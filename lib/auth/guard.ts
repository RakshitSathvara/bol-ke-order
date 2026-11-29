import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { DEMO_DISTRIBUTOR_ID, DEMO_SHOP_ID, DISTRIBUTOR_COOKIE } from "@/domain/demo";
import { db } from "@/lib/db";
import type { DistributorScope } from "@/lib/distributor/store";
import { listShopDistributors } from "@/lib/shop/distributors";
import type { StoreScope } from "@/lib/shop/store";

/**
 * Who is asking. There is no sign-in: the store site works for the demo shop
 * (domain/demo.ts) and the distributors it buys from; the distributor site
 * works for whichever distributor its picker chose, Sharma Traders unless
 * another was picked.
 *
 * Every route still asks for its scope and answers 401 without one, so a real
 * sign-in can come back here without changing the routes.
 */

const CACHE_MS = 30_000;
let storeCache: { at: number; scope: StoreScope } | null = null;
let distributorCache: { at: number; ids: Set<string> } | null = null;

/** The shop the store site works for, with its distributors, in the shape the store's data layer takes. */
export async function storeScope(): Promise<StoreScope | null> {
  if (storeCache && Date.now() - storeCache.at < CACHE_MS) return storeCache.scope;
  try {
    const distributors = await listShopDistributors(DEMO_SHOP_ID);
    if (distributors.length === 0) return null;
    const scope = { shopId: DEMO_SHOP_ID, distributors };
    storeCache = { at: Date.now(), scope };
    return scope;
  } catch {
    console.error("guard: the shop's distributors could not be read");
    return null;
  }
}

async function knownDistributors(): Promise<Set<string>> {
  if (distributorCache && Date.now() - distributorCache.at < CACHE_MS) return distributorCache.ids;
  const { data, error } = await db().from("distributors").select("id");
  if (error) return new Set();
  distributorCache = { at: Date.now(), ids: new Set(data.map((row) => row.id as string)) };
  return distributorCache.ids;
}

/** The distributor the distributor site works for. */
export async function distributorScope(): Promise<DistributorScope | null> {
  const chosen = (await cookies()).get(DISTRIBUTOR_COOKIE)?.value;
  if (chosen && chosen !== DEMO_DISTRIBUTOR_ID && (await knownDistributors()).has(chosen)) {
    return { distributorId: chosen };
  }
  return { distributorId: DEMO_DISTRIBUTOR_ID };
}

export function unauthorized(): NextResponse {
  return NextResponse.json({ error: "unauthorized" }, { status: 401 });
}
