import "server-only";
import type { Distributor } from "@/domain/schema";
import { db } from "@/lib/db";

/**
 * The distributors a shop buys from, in the order they were added: the order
 * the shop sees them in, in summaries and questions. Throws on a database error.
 *
 * Active links only (Plan 04, decision 1): a link still waiting for the other
 * side's yes, or declined, shows the shop none of that distributor's items or
 * prices and takes no order. This feeds the guard and lib/orders/store.ts, so
 * matching, speech hints, the catalogue and sending all follow.
 */
export async function listShopDistributors(shopId: string): Promise<Distributor[]> {
  const { data, error } = await db()
    .from("shop_distributors")
    .select("created_at, distributors!inner(id, name)")
    .eq("shop_id", shopId)
    .eq("status", "active")
    .order("created_at");
  if (error) throw new Error(`shop distributors lookup failed: ${error.code ?? "unknown"}`);
  return data.map((row) => {
    const distributor = row.distributors as unknown as Distributor;
    return { id: distributor.id, name: distributor.name };
  });
}
