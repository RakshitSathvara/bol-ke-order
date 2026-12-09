import "server-only";
import { db } from "@/lib/db";
import type { StoreScope } from "@/lib/shop/store";
import { forgetHints } from "@/lib/stt/hints";
import { CatalogueError, sharedList } from "./shared";
import type { ShopProduct } from "./types";

/**
 * The groceries a shop picked (Plan 04, step 9). Not a list of what it may
 * order: speech-to-text listens for these names first, and the Catalogue
 * screen can show "my items". An item it did not pick is heard and matched
 * as before.
 */

const failed = (label: string, code?: string): never => {
  console.error(`picks: ${label} failed`, code ?? "");
  throw new CatalogueError("server");
};

async function pickedKeys(shopId: string): Promise<Set<string>> {
  const { data, error } = await db().from("shop_picks").select("product_key").eq("shop_id", shopId);
  if (error) failed("pick list", error.code);
  return new Set(((data ?? []) as { product_key: string }[]).map((row) => row.product_key));
}

/** The shared list as this shop sees it: what it picked, and what its distributors stock. */
export async function shopProducts(scope: StoreScope): Promise<ShopProduct[]> {
  const [{ products, rows }, picked] = await Promise.all([sharedList(), pickedKeys(scope.shopId)]);
  const mine = new Set(scope.distributors.map((distributor) => distributor.id));
  const stocked = new Set(rows.filter((row) => mine.has(row.distributor_id)).map((row) => row.product_key));
  return products.map((product) => ({
    ...product,
    picked: picked.has(product.product_key),
    available: stocked.has(product.product_key),
  }));
}

/** Replaces the shop's picks with these products. Keys not in the shared list are ignored. */
export async function savePicks(scope: StoreScope, keys: string[]): Promise<ShopProduct[]> {
  const { described } = await sharedList();
  const wanted = new Set(keys.filter((key) => described.has(key)));
  const before = await pickedKeys(scope.shopId);
  const gone = [...before].filter((key) => !wanted.has(key));
  const added = [...wanted].filter((key) => !before.has(key));
  if (gone.length > 0) {
    const removed = await db().from("shop_picks").delete().eq("shop_id", scope.shopId).in("product_key", gone);
    if (removed.error) failed("pick delete", removed.error.code);
  }
  if (added.length > 0) {
    const inserted = await db()
      .from("shop_picks")
      .insert(added.map((product_key) => ({ shop_id: scope.shopId, product_key })));
    if (inserted.error) failed("pick insert", inserted.error.code);
  }
  // Its names come first in what speech-to-text listens for, from the next clip.
  forgetHints(scope.shopId);
  return shopProducts(scope);
}
