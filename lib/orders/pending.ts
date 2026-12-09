import "server-only";
import type { Distributor, PendingInput, Unit } from "@/domain/schema";
import { db } from "@/lib/db";
import { supabaseMatchFn } from "@/lib/match/matcher";
import { pickUnique } from "./compute";
import { OrderError } from "./errors";
import { rateFor } from "./route";

/**
 * The shop's pending orders: items it wants and no agency has now. Nothing here
 * is ever ordered by itself. When an agency has the item again the shop is told
 * once, with the agency's rate, and adds it to its order if it still wants it.
 */

export type PendingItem = {
  id: string;
  name: string;
  quantity: number;
  unit: Unit;
  created_at: string;
  /** Agencies that have it in stock now, each with its rate for one of this unit. */
  offers: { distributor_id: string; distributor_name: string; catalogue_item_id: string; rate: number | null }[];
};

type Row = {
  id: string;
  product_key: string | null;
  name: string;
  quantity: number | string;
  unit: Unit;
  created_at: string;
};

/** Keeps an item. Asking for it again changes its quantity. */
export async function addPending(shopId: string, item: PendingInput): Promise<void> {
  let key: string | null = null;
  let name = item.name.trim().slice(0, 200);
  if (item.catalogue_item_id) {
    const found = await db()
      .from("catalogue_items")
      .select("id, product_key, name, variant, pack_size")
      .eq("id", item.catalogue_item_id)
      .maybeSingle();
    if (found.error) throw new OrderError("server");
    if (found.data) {
      key = found.data.product_key ?? found.data.id;
      name = [found.data.name, found.data.variant, found.data.pack_size].filter(Boolean).join(" ");
    }
  }
  if (name === "") throw new OrderError("invalid_lines");

  const existing = await db().from("pending_items").select("id, product_key, name").eq("shop_id", shopId);
  if (existing.error) throw new OrderError("server");
  const same = existing.data.find((row) =>
    key ? row.product_key === key : row.product_key === null && row.name.toLowerCase() === name.toLowerCase(),
  );
  const values = { quantity: item.quantity, unit: item.unit, updated_at: new Date().toISOString() };
  const saved = same
    ? await db().from("pending_items").update(values).eq("id", same.id).select("id").single()
    : await db().from("pending_items").insert({ ...values, shop_id: shopId, product_key: key, name }).select("id").single();
  if (saved.error) {
    console.error("pending: save failed", saved.error.code);
    throw new OrderError("server");
  }
  if (same || !key) return;

  // Kept although a catalogue still shows it, such as the rest of an order an
  // agency could only partly supply: it is not "back" until it has been away.
  const rows = () => db().from("catalogue_items").select("id").eq("in_stock", true).limit(1);
  const listed = await (isUuid(key) ? rows().or(`product_key.eq.${key},id.eq.${key}`) : rows().eq("product_key", key));
  if (listed.error || listed.data.length === 0) return;
  const noted = await db().from("reminders_told").upsert({ shop_id: shopId, key: stillListed(saved.data.id) });
  if (noted.error) console.error("pending: note failed", noted.error.code);
}

/** Kept with the reminders told: this pending item has been in a catalogue all along. */
export const stillListed = (pendingId: string): string => `listed:${pendingId}`;

const isUuid = (value: string) => /^[0-9a-f-]{36}$/i.test(value);

/** The rows at the shop's agencies for these products: by shared key, or by a row's own id. */
async function rowsFor(distributorIds: string[], keys: string[]) {
  if (keys.length === 0 || distributorIds.length === 0) return [];
  const rows = () =>
    db()
      .from("catalogue_items")
      .select("id, distributor_id, product_key, in_stock, mrp, unit, case_size, box_size")
      .in("distributor_id", distributorIds)
      .eq("in_stock", true);
  const [shared, own] = await Promise.all([
    rows().in("product_key", keys),
    rows().is("product_key", null).in("id", keys.filter(isUuid)),
  ]);
  if (shared.error || own.error) throw new OrderError("server");
  return [...shared.data, ...own.data];
}

export async function listPending(shopId: string, distributors: Distributor[]): Promise<PendingItem[]> {
  const { data, error } = await db()
    .from("pending_items")
    .select("id, product_key, name, quantity, unit, created_at")
    .eq("shop_id", shopId)
    .order("created_at");
  if (error) throw new OrderError("server");
  const rows = data as Row[];
  const ids = distributors.map((distributor) => distributor.id);

  // An item kept by name may have come into a catalogue since: look again, and
  // remember the product once exactly one fits.
  for (const row of rows.filter((one) => one.product_key === null)) {
    const found = pickUnique(await supabaseMatchFn(db(), ids, shopId)(row.name.toLowerCase()).catch(() => []), 0.75);
    if (!found) continue;
    const item = await db()
      .from("catalogue_items")
      .select("id, product_key")
      .eq("id", found.catalogue_item_id)
      .maybeSingle();
    if (item.error || !item.data) continue;
    const key: string = item.data.product_key ?? item.data.id;
    if (rows.some((other) => other.product_key === key)) continue;
    const kept = await db().from("pending_items").update({ product_key: key }).eq("id", row.id);
    if (!kept.error) row.product_key = key;
  }

  const catalogue = await rowsFor(ids, [...new Set(rows.flatMap((row) => row.product_key ?? []))]);
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    quantity: Number(row.quantity),
    unit: row.unit,
    created_at: row.created_at,
    offers: distributors.flatMap((distributor) =>
      catalogue
        .filter(
          (item) => item.distributor_id === distributor.id && (item.product_key ?? item.id) === row.product_key,
        )
        .map((item) => ({
          distributor_id: distributor.id,
          distributor_name: distributor.name,
          catalogue_item_id: item.id,
          rate: rateFor(row.unit, {
            distributor_id: distributor.id,
            catalogue_item_id: item.id,
            in_stock: true,
            mrp: item.mrp === null ? null : Number(item.mrp),
            packing: { unit: item.unit, case_size: item.case_size, box_size: item.box_size },
          }),
        })),
    ),
  }));
}

export async function changePending(shopId: string, id: string, quantity: number): Promise<void> {
  const { data, error } = await db()
    .from("pending_items")
    .update({ quantity, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("shop_id", shopId)
    .select("id");
  if (error) throw new OrderError("server");
  if (data.length === 0) throw new OrderError("not_found");
}

export async function removePending(shopId: string, id: string): Promise<void> {
  const { error } = await db().from("pending_items").delete().eq("id", id).eq("shop_id", shopId);
  if (error) throw new OrderError("server");
}

/** Takes off what has just been sent to an agency. Never fails the send: the order has gone. */
export async function clearOrdered(shopId: string, productKeys: string[]): Promise<void> {
  if (productKeys.length === 0) return;
  const { error } = await db()
    .from("pending_items")
    .delete()
    .eq("shop_id", shopId)
    .in("product_key", [...new Set(productKeys)]);
  if (error) console.error("pending: clearing sent items failed", error.code);
}
