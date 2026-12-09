import "server-only";
import { UNITS, type OrderView, type Unit } from "@/domain/schema";
import { db } from "@/lib/db";
import { money } from "@/lib/orders/compute";
import { deliveryCheck } from "@/lib/orders/delivery";
import { OrderError } from "@/lib/orders/errors";
import { needsCheck } from "@/lib/orders/steps";
import { getOrder } from "@/lib/orders/store";
import { FieldError, ShopError, fail } from "@/lib/shop/errors";
import { amount, inStockUnit, stockUnitOf, type StockUnit } from "./compute";

/**
 * The shop's own stock. Every change goes through the database's move_stock,
 * which writes its date and reason, so the history always adds up.
 */

export type ShopItem = {
  id: string;
  product_key: string | null;
  label: string;
  brand: string | null;
  unit: StockUnit;
  case_size: number | null;
  box_size: number | null;
  quantity: number;
  selling_price: number | null;
  average_cost: number | null;
  low_level: number;
  low_since: string | null;
  /** False until a starting stock, a count or a delivery has been entered. */
  counted: boolean;
};

export const REMOVAL_REASONS = ["expired", "damaged", "lost"] as const;
export type RemovalReason = (typeof REMOVAL_REASONS)[number];
export type MoveReason = RemovalReason | "opening" | "delivery" | "sale" | "count" | "return";

export type StockMove = {
  id: number;
  change: number;
  quantity_after: number;
  reason: MoveReason;
  note: string | null;
  created_at: string;
};

const COLUMNS =
  "id, product_key, label, brand, unit, case_size, box_size, quantity, selling_price, average_cost, low_level, low_since, counted";

const toItem = (row: Record<string, unknown>): ShopItem => ({
  ...(row as ShopItem),
  quantity: Number(row.quantity),
  selling_price: row.selling_price === null ? null : Number(row.selling_price),
  average_cost: row.average_cost === null ? null : Number(row.average_cost),
  low_level: Number(row.low_level),
});

export const isLow = (item: Pick<ShopItem, "quantity" | "low_level" | "counted">): boolean =>
  item.counted && item.quantity <= item.low_level;

/** The shop's items: low ones first, then by name. */
export async function listStock(shopId: string): Promise<ShopItem[]> {
  const { data, error } = await db().from("shop_items").select(COLUMNS).eq("shop_id", shopId).order("label").limit(5000);
  if (error) fail("stock list", error.code);
  const items = (data as Record<string, unknown>[]).map(toItem);
  return [...items.filter(isLow), ...items.filter((item) => !isLow(item))];
}

export async function getItem(shopId: string, id: string): Promise<ShopItem> {
  const { data, error } = await db().from("shop_items").select(COLUMNS).eq("shop_id", shopId).eq("id", id).maybeSingle();
  if (error) fail("stock lookup", error.code);
  if (!data) throw new ShopError("not_found");
  return toItem(data as Record<string, unknown>);
}

export async function itemHistory(shopId: string, id: string, limit = 100): Promise<StockMove[]> {
  await getItem(shopId, id);
  const { data, error } = await db()
    .from("stock_moves")
    .select("id, change, quantity_after, reason, note, created_at")
    .eq("shop_item_id", id)
    .order("id", { ascending: false })
    .limit(limit);
  if (error) fail("stock history", error.code);
  return data!.map((row) => ({ ...row, change: Number(row.change), quantity_after: Number(row.quantity_after) }) as StockMove);
}

/** The shop's item for each catalogue row, made the first time the shop keeps that product. */
export async function itemsForCatalogue(shopId: string, catalogueIds: string[]): Promise<Map<string, ShopItem>> {
  const unique = [...new Set(catalogueIds)];
  if (unique.length === 0) return new Map();
  const rows = await db()
    .from("catalogue_items")
    .select("id, product_key, brand, name, variant, pack_size, unit, case_size, box_size, mrp")
    .in("id", unique);
  if (rows.error) fail("stock catalogue lookup", rows.error.code);
  const keyOf = new Map(rows.data!.map((row) => [row.id as string, (row.product_key ?? row.id) as string]));
  const find = async () => {
    const found = await db().from("shop_items").select(COLUMNS).eq("shop_id", shopId).in("product_key", [...keyOf.values()]);
    if (found.error) fail("stock lookup", found.error.code);
    return new Map((found.data as Record<string, unknown>[]).map((row) => [row.product_key as string, toItem(row)]));
  };
  let have = await find();
  const missing = rows.data!.filter((row) => !have.has(keyOf.get(row.id)!));
  if (missing.length > 0) {
    const seen = new Set<string>();
    const made = await db().from("shop_items").insert(
      missing.flatMap((row) => {
        const key = keyOf.get(row.id)!;
        if (seen.has(key)) return [];
        seen.add(key);
        const { unit, per } = stockUnitOf(row);
        return [
          {
            shop_id: shopId,
            product_key: key,
            label: [row.name, row.variant, row.pack_size].filter(Boolean).join(" "),
            brand: row.brand,
            unit,
            case_size: row.case_size,
            box_size: row.box_size,
            average_cost: row.mrp === null ? null : Number(row.mrp) / per,
          },
        ];
      }),
    );
    // Made by another request at the same moment: that one is as good.
    if (made.error && made.error.code !== "23505") fail("stock item insert", made.error.code);
    have = await find();
  }
  return new Map([...keyOf].flatMap(([id, key]) => (have.has(key) ? [[id, have.get(key)!] as const] : [])));
}

const NOT_ENOUGH = "P0003";

async function move(
  item: ShopItem,
  change: number,
  reason: MoveReason,
  more: { unit_cost?: number | null; note?: string | null } = {},
): Promise<void> {
  const { error } = await db().rpc("move_stock", {
    p_item_id: item.id,
    p_change: amount(change),
    p_reason: reason,
    p_unit_cost: more.unit_cost ?? null,
    p_note: more.note ?? null,
  });
  if (error) {
    if (error.code === NOT_ENOUGH) throw new FieldError("not_enough");
    fail("stock move", error.code);
  }
}

/** A quantity said in any unit, in the item's own. */
export function quantityFor(item: ShopItem, quantity: unknown, unit: unknown): number {
  if (typeof quantity !== "number" || !Number.isFinite(quantity) || quantity < 0 || quantity > 100_000) {
    throw new FieldError("quantity");
  }
  const said: Unit = unit === undefined || unit === null ? item.unit : (unit as Unit);
  if (!UNITS.includes(said)) throw new FieldError("unit");
  const counted = inStockUnit(quantity, said, item);
  if (counted === null) throw new FieldError("unit"); // the carton or box size is not known
  return counted;
}

/**
 * Says how many there are: the starting stock the first time, and after that a
 * count that puts the stock right.
 */
export async function setCount(shopId: string, id: string, quantity: unknown, unit?: unknown): Promise<ShopItem> {
  const item = await getItem(shopId, id);
  const counted = quantityFor(item, quantity, unit);
  if (!item.counted) await move(item, counted, "opening", { unit_cost: item.average_cost });
  else if (counted !== item.quantity) await move(item, counted - item.quantity, "count");
  return getItem(shopId, id);
}

/** Takes goods off the shelf as a loss: expired, damaged or lost. */
export async function removeStock(
  shopId: string,
  id: string,
  quantity: unknown,
  reason: unknown,
  unit?: unknown,
): Promise<ShopItem> {
  if (!REMOVAL_REASONS.includes(reason as RemovalReason)) throw new FieldError("reason");
  const item = await getItem(shopId, id);
  const gone = quantityFor(item, quantity, unit);
  if (gone <= 0) throw new FieldError("quantity");
  await move(item, -gone, reason as RemovalReason);
  return getItem(shopId, id);
}

/** The selling price and the level at which the shop wants to be told. */
export async function changeItem(
  shopId: string,
  id: string,
  patch: { selling_price?: unknown; low_level?: unknown },
): Promise<ShopItem> {
  const item = await getItem(shopId, id);
  const change: Record<string, unknown> = { updated_at: new Date().toISOString() };
  const number = (value: unknown, field: string, max: number) => {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > max) throw new FieldError(field);
    return value;
  };
  if (patch.selling_price !== undefined) {
    const price = patch.selling_price === null ? null : money(number(patch.selling_price, "selling_price", 100_000));
    if (price === 0) throw new FieldError("selling_price");
    change.selling_price = price;
  }
  if (patch.low_level !== undefined) {
    const level = amount(number(patch.low_level, "low_level", 100_000));
    change.low_level = level;
    change.low_since = item.quantity <= level ? (item.low_since ?? new Date().toISOString()) : null;
  }
  const { error } = await db().from("shop_items").update(change).eq("id", id);
  if (error) fail("stock item update", error.code);
  return getItem(shopId, id);
}

/** Starts keeping a product: one from an agency's catalogue. */
export async function keepItem(
  shopId: string,
  distributorIds: string[],
  catalogueItemId: string,
): Promise<ShopItem> {
  const row = await db().from("catalogue_items").select("distributor_id").eq("id", catalogueItemId).maybeSingle();
  if (row.error) fail("stock catalogue lookup", row.error.code);
  if (!row.data || !distributorIds.includes(row.data.distributor_id)) throw new ShopError("not_found");
  return (await itemsForCatalogue(shopId, [catalogueItemId])).get(catalogueItemId)!;
}

// --- Checking a delivery -------------------------------------------------------

export type CheckResult = {
  order: OrderView;
  /** Goods received that could not be counted into the stock: their carton or box size is not known. */
  not_counted: string[];
};

/**
 * What the shop says it received. The good goods go into its stock and decide
 * what it owes; anything missing or bad is a problem for the agency to agree
 * to. While it has not agreed, the shop may put its own count right.
 */
export async function checkDelivery(shopId: string, orderId: string, input: unknown): Promise<CheckResult> {
  const order = await getOrder(shopId, orderId);
  const again = order.problem_status === "open";
  if (!needsCheck(order) && !again) throw new OrderError("not_allowed");
  const lines = order.lines.map((line, line_index) => ({ ...line, line_index }));
  const checked = deliveryCheck(lines, input);
  if (!checked.ok) throw new FieldError("lines");

  const items = await itemsForCatalogue(
    shopId,
    lines.flatMap((line) => line.catalogue_item_id ?? []),
  );
  const packings = await packingOf(lines.flatMap((line) => line.catalogue_item_id ?? []));
  const notCounted: string[] = [];
  const changes = new Map<string, { item_id: string; change: number; unit_cost: number | null }>();
  checked.lines.forEach((received, index) => {
    const line = lines[index];
    const name = line.label ?? line.item;
    const item = items.get(line.catalogue_item_id ?? "");
    const packing = packings.get(line.catalogue_item_id ?? "");
    const arrived = received.received_quantity - (again ? (line.received_quantity ?? 0) : 0);
    if (arrived === 0) return;
    if (!item || !packing || line.units_per === null) {
      notCounted.push(name);
      return;
    }
    const per = stockUnitOf(packing).per;
    const change = amount(arrived * line.units_per * per);
    const before = changes.get(item.id);
    changes.set(item.id, {
      item_id: item.id,
      change: amount((before?.change ?? 0) + change),
      unit_cost: line.unit_price === null ? null : line.unit_price / per,
    });
  });

  const { error } = await db().rpc("confirm_delivery", {
    p_order_id: orderId,
    p_lines: checked.lines,
    p_payable: checked.payable,
    p_disputed: checked.disputed,
    p_problem: checked.problem ? "open" : again ? "agreed" : null,
    p_stock: [...changes.values()].filter((one) => one.change !== 0),
  });
  if (error) {
    if (error.code === "P0002") throw new OrderError("not_allowed");
    if (error.code === NOT_ENOUGH) throw new FieldError("not_enough");
    fail("delivery check", error.code);
  }
  return { order: await getOrder(shopId, orderId), not_counted: notCounted };
}

async function packingOf(catalogueIds: string[]) {
  if (catalogueIds.length === 0) return new Map<string, { unit: Unit; case_size: number | null; box_size: number | null }>();
  const { data, error } = await db()
    .from("catalogue_items")
    .select("id, unit, case_size, box_size")
    .in("id", [...new Set(catalogueIds)]);
  if (error) fail("packing lookup", error.code);
  return new Map(data!.map((row) => [row.id as string, row as { unit: Unit; case_size: number | null; box_size: number | null }]));
}
