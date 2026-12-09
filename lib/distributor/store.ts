import "server-only";
import type { DeliveryReason, Unit } from "@/domain/schema";
import { db } from "@/lib/db";
import { isDay, today } from "@/lib/dates";
import { money, priceOf, unitsPerOrderUnit } from "@/lib/orders/compute";
import { acceptance } from "@/lib/orders/delivery";
import { ORDER_STEP_COLUMNS, orderSteps, placedTotal, type OrderStepRow } from "@/lib/orders/steps";
import {
  FieldError,
  ShopError,
  catalogueRow,
  catalogueRows,
  countRows,
  fail,
} from "@/lib/shop/store";
import type { CatalogueRow } from "@/lib/shop/types";
import type { DistributorPatch, ItemInput, NewShop } from "@/lib/shop/validate";
import { transitionFor, type OrderAction } from "./status";
import type {
  DemandRow,
  DistributorOverview,
  DistributorProfile,
  InboxLine,
  InboxOrder,
  InboxOrderDetail,
  InboxStatus,
  ShopRow,
} from "./types";

/**
 * Data for the distributor's screens. Every call names the distributor that is
 * asking (lib/auth/guard.ts); another distributor's shops, orders and catalogue
 * are never returned.
 */
export type DistributorScope = { distributorId: string };

const INBOX: InboxStatus[] = ["sent", "accepted", "dispatched", "delivered", "declined"];

export async function getProfile(scope: DistributorScope): Promise<DistributorProfile> {
  const { data, error } = await db()
    .from("distributors")
    .select("id, name, whatsapp_number")
    .eq("id", scope.distributorId)
    .maybeSingle();
  if (error) fail("distributor lookup", error.code);
  if (!data) throw new ShopError("not_found");
  const all = await db().from("distributors").select("id, name").order("name");
  if (all.error) fail("distributor list", all.error.code);
  return { distributor: data, distributors: all.data! };
}

export async function updateProfile(
  scope: DistributorScope,
  patch: DistributorPatch,
): Promise<DistributorProfile> {
  const { error } = await db().from("distributors").update(patch).eq("id", scope.distributorId);
  if (error) fail("distributor update", error.code);
  return getProfile(scope);
}

// --- Orders ----------------------------------------------------------------

type OrderRow = OrderStepRow & {
  id: string;
  status: InboxStatus;
  shop_id: string;
  sent_at: string | null;
  updated_at: string;
  shops: { name: string; owner_phone?: string | null };
  order_lines: {
    line_index: number;
    quantity: number | string | null;
    accepted_quantity: number | string | null;
  }[];
};

const toInbox = (row: OrderRow): InboxOrder => ({
  id: row.id,
  status: row.status,
  shop_id: row.shop_id,
  shop_name: row.shops.name,
  sent_at: row.sent_at,
  updated_at: row.updated_at,
  estimated_total: placedTotal(row),
  line_count: row.order_lines.length,
  partly: row.order_lines.some(
    (line) => line.accepted_quantity !== null && Number(line.accepted_quantity) < Number(line.quantity),
  ),
  ...orderSteps(row),
});

/** Orders placed with this distributor, newest first. Drafts never appear. */
export async function listOrders(scope: DistributorScope, limit = 200): Promise<InboxOrder[]> {
  const { data, error } = await db()
    .from("orders")
    .select(
      `id, status, shop_id, sent_at, updated_at, ${ORDER_STEP_COLUMNS}, shops!inner(name), order_lines(line_index, quantity, accepted_quantity)`,
    )
    .eq("distributor_id", scope.distributorId)
    .in("status", INBOX)
    .order("sent_at", { ascending: false })
    .limit(limit);
  if (error) fail("inbox list", error.code);
  return (data as unknown as OrderRow[]).map(toInbox);
}

export async function getOrder(scope: DistributorScope, orderId: string): Promise<InboxOrderDetail> {
  const { data, error } = await db()
    .from("orders")
    .select(
      `id, status, shop_id, sent_at, updated_at, distributor_note, ${ORDER_STEP_COLUMNS}, shops!inner(name, owner_phone), order_lines(line_index, item, variant, pack_size, quantity, unit, catalogue_item_id, unit_price, units_per, accepted_quantity, received_quantity, received_reason, received_note, catalogue_items(distributor_item_code, name, variant, pack_size, unit, mrp, case_size, box_size, in_stock))`,
    )
    .eq("id", orderId)
    .eq("distributor_id", scope.distributorId)
    .in("status", INBOX)
    .maybeSingle();
  if (error) fail("inbox order lookup", error.code);
  if (!data) throw new ShopError("not_found");

  type LineRow = {
    line_index: number;
    item: string;
    variant: string | null;
    pack_size: string | null;
    quantity: number | string | null;
    unit: Unit;
    catalogue_item_id: string | null;
    unit_price: number | string | null;
    units_per: number | string | null;
    accepted_quantity: number | string | null;
    received_quantity: number | string | null;
    received_reason: DeliveryReason | null;
    received_note: string | null;
    catalogue_items: {
      distributor_item_code: string | null;
      name: string;
      variant: string | null;
      pack_size: string | null;
      unit: Unit;
      mrp: number | string | null;
      case_size: number | null;
      box_size: number | null;
      in_stock: boolean;
    } | null;
  };
  const numberOr = (value: number | string | null) => (value === null ? null : Number(value));
  const row = data as unknown as OrderRow & { distributor_note: string | null; order_lines: LineRow[] };

  const lines: InboxLine[] = [...row.order_lines]
    .sort((a, b) => a.line_index - b.line_index)
    .map((line) => {
      const item = line.catalogue_items;
      const quantity = numberOr(line.quantity);
      const accepted = numberOr(line.accepted_quantity);
      // Shown at the prices it was sent with; an older order shows today's, and says so.
      const saved = line.unit_price !== null;
      const price = saved ? Number(line.unit_price) : numberOr(item?.mrp ?? null);
      const per = saved ? numberOr(line.units_per) : item ? unitsPerOrderUnit(line.unit, item) : null;
      return {
        line_index: line.line_index,
        catalogue_item_id: line.catalogue_item_id,
        in_stock: item?.in_stock ?? false,
        label: item
          ? [item.name, item.variant, item.pack_size].filter(Boolean).join(" ")
          : [line.item, line.variant, line.pack_size].filter(Boolean).join(" "),
        code: item?.distributor_item_code ?? null,
        matched: item !== null,
        quantity,
        unit: line.unit,
        units: quantity !== null && per !== null ? money((accepted ?? quantity) * per) : null,
        sold_as: item?.unit ?? null,
        unit_price: price,
        units_per: per,
        price_saved: saved || !item,
        accepted_quantity: accepted,
        received_quantity: numberOr(line.received_quantity),
        received_reason: line.received_reason,
        received_note: line.received_note,
        line_total: priceOf(accepted ?? quantity, per, price),
      };
    });

  return {
    ...toInbox(row),
    shop_phone: row.shops.owner_phone ?? null,
    distributor_note: row.distributor_note,
    prices_are_todays: lines.some((line) => !line.price_saved),
    lines,
  };
}

/** A day the goods can arrive on: today or later. */
export function deliveryDay(value: unknown): string {
  if (!isDay(value) || value < today()) throw new FieldError("expected_date");
  return value;
}

/**
 * Moves an order one step: accept or decline a new one, dispatch an accepted
 * one, deliver a dispatched one. The update only applies from the expected
 * status, so two people clicking at once cannot both succeed.
 *
 * Accepting needs the delivery day, and may accept less of a line than was
 * ordered (lib/orders/delivery.ts). When nothing can be supplied the order is
 * to be declined instead.
 */
export async function actOnOrder(
  scope: DistributorScope,
  orderId: string,
  action: OrderAction,
  note: string | null,
  accepting: { lines?: unknown; expected_date?: unknown } = {},
): Promise<InboxOrderDetail> {
  const order = await getOrder(scope, orderId); // 404 unless it is this distributor's
  const { from, to } = transitionFor(action);

  if (action === "accept") {
    const day = deliveryDay(accepting.expected_date);
    const accepted = acceptance(order.lines, accepting.lines);
    if (!accepted.ok) throw new FieldError(accepted.reason === "none" ? "all_unavailable" : "lines");
    const done = await db().rpc("accept_order", {
      p_order_id: orderId,
      p_lines: accepted.lines,
      p_total: accepted.total,
      p_expected_date: day,
      p_note: note,
    });
    if (done.error) {
      if (done.error.code === "P0002") throw new ShopError("conflict");
      fail("order accept", done.error.code);
    }
    return getOrder(scope, orderId);
  }

  const now = new Date().toISOString();
  const change: Record<string, unknown> = { status: to, updated_at: now };
  if (note !== null || action === "decline") change.distributor_note = note;
  if (action === "dispatch") change.dispatched_at = now;
  if (action === "deliver") change.delivered_at = now;

  const updated = await db()
    .from("orders")
    .update(change)
    .eq("id", orderId)
    .eq("status", from)
    .select("id");
  if (updated.error) fail("order status update", updated.error.code);
  if (updated.data!.length === 0) throw new ShopError("conflict");
  return getOrder(scope, orderId);
}

/** A new delivery day for an order not delivered yet. The first one is kept. */
export async function changeDeliveryDay(
  scope: DistributorScope,
  orderId: string,
  value: unknown,
): Promise<InboxOrderDetail> {
  const order = await getOrder(scope, orderId);
  const day = deliveryDay(value);
  const updated = await db()
    .from("orders")
    .update({
      expected_date: day,
      // An order accepted before dates existed gets its first one now.
      first_expected_date: order.first_expected_date ?? day,
      updated_at: new Date().toISOString(),
    })
    .eq("id", orderId)
    .in("status", ["accepted", "dispatched"])
    .select("id");
  if (updated.error) fail("delivery day update", updated.error.code);
  if (updated.data!.length === 0) throw new ShopError("conflict");
  return getOrder(scope, orderId);
}

/**
 * The agency's answer to a problem the shop reported. Agreeing settles it: the
 * shop owes only for the good goods. A reply leaves it open and is shown to the shop.
 */
export async function answerProblem(
  scope: DistributorScope,
  orderId: string,
  answer: { agree: boolean; reply: string | null },
): Promise<InboxOrderDetail> {
  await getOrder(scope, orderId);
  const updated = await db()
    .from("orders")
    .update({
      ...(answer.agree ? { problem_status: "agreed", disputed_total: 0 } : {}),
      ...(answer.reply !== null ? { problem_reply: answer.reply } : {}),
    })
    .eq("id", orderId)
    .eq("problem_status", "open")
    .select("id");
  if (updated.error) fail("problem answer", updated.error.code);
  if (updated.data!.length === 0) throw new ShopError("conflict");
  return getOrder(scope, orderId);
}

// --- Catalogue -------------------------------------------------------------

export const listCatalogue = (scope: DistributorScope) => catalogueRows(scope.distributorId, null);

export async function updateItem(
  scope: DistributorScope,
  itemId: string,
  patch: ItemInput,
): Promise<CatalogueRow> {
  await catalogueRow(scope.distributorId, null, itemId); // 404 unless it is theirs
  const { error } = await db().from("catalogue_items").update(patch).eq("id", itemId);
  if (error) {
    if (error.code === "23505") throw new ShopError("conflict"); // item code already used
    fail("catalogue item update", error.code);
  }
  return catalogueRow(scope.distributorId, null, itemId);
}

export async function addItem(scope: DistributorScope, item: ItemInput): Promise<CatalogueRow> {
  const { data, error } = await db()
    .from("catalogue_items")
    .insert({ ...item, distributor_id: scope.distributorId })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") throw new ShopError("conflict");
    fail("catalogue item insert", error.code);
  }
  return catalogueRow(scope.distributorId, null, data!.id);
}

// --- Shops -----------------------------------------------------------------

export async function listShops(scope: DistributorScope): Promise<ShopRow[]> {
  const [shops, orders] = await Promise.all([
    db()
      .from("shop_distributors")
      .select("shops!inner(id, name, owner_phone)")
      .eq("distributor_id", scope.distributorId),
    listOrders(scope, 2000),
  ]);
  if (shops.error) fail("shop list", shops.error.code);

  const linked = shops.data!
    .map((row) => row.shops as unknown as { id: string; name: string; owner_phone: string | null })
    .sort((a, b) => a.name.localeCompare(b.name));
  return linked.map((shop) => {
    const placed = orders.filter((order) => order.shop_id === shop.id && order.status !== "declined");
    return {
      id: shop.id,
      name: shop.name,
      owner_phone: shop.owner_phone,
      orders: placed.length,
      value: placed.reduce((sum, order) => sum + (order.estimated_total ?? 0), 0),
      last_order_at: placed[0]?.sent_at ?? null,
    };
  });
}

/** Adds a shop to this distributor's list. */
export async function addShop(scope: DistributorScope, shop: NewShop): Promise<ShopRow> {
  const created = await db()
    .from("shops")
    .insert({ ...shop, distributor_id: scope.distributorId })
    .select("id")
    .single();
  if (created.error) fail("shop insert", created.error.code);
  const shopId = created.data!.id as string;
  const linked = await db()
    .from("shop_distributors")
    .insert({ shop_id: shopId, distributor_id: scope.distributorId });
  if (linked.error) fail("shop link insert", linked.error.code);
  return (await listShops(scope)).find((row) => row.id === shopId)!;
}

// --- Dashboard -------------------------------------------------------------

async function demand(scope: DistributorScope, limit = 8): Promise<DemandRow[]> {
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { data, error } = await db()
    .from("order_lines")
    .select(
      "order_id, quantity, unit, units_per, catalogue_item_id, orders!inner(status, sent_at), catalogue_items!inner(distributor_item_code, name, variant, pack_size, unit, case_size, box_size, distributor_id)",
    )
    .eq("catalogue_items.distributor_id", scope.distributorId)
    .in("orders.status", ["sent", "accepted", "dispatched", "delivered"])
    .gte("orders.sent_at", since)
    .limit(5000);
  if (error) fail("demand", error.code);

  type Row = {
    order_id: string;
    quantity: number | string | null;
    unit: Unit;
    units_per: number | string | null;
    catalogue_item_id: string;
    catalogue_items: {
      distributor_item_code: string | null;
      name: string;
      variant: string | null;
      pack_size: string | null;
      unit: Unit;
      case_size: number | null;
      box_size: number | null;
    };
  };
  const byItem = new Map<string, DemandRow & { seen: Set<string> }>();
  for (const row of data as unknown as Row[]) {
    const item = row.catalogue_items;
    // A carton or box of unknown size is counted as one: it was ordered all the same.
    const per = row.units_per === null ? unitsPerOrderUnit(row.unit, item) : Number(row.units_per);
    const units = money((row.quantity === null ? 0 : Number(row.quantity)) * (per ?? 1));
    const entry = byItem.get(row.catalogue_item_id) ?? {
      catalogue_item_id: row.catalogue_item_id,
      label: [item.name, item.variant, item.pack_size].filter(Boolean).join(" "),
      code: item.distributor_item_code,
      units: 0,
      sold_as: item.unit,
      orders: 0,
      seen: new Set<string>(),
    };
    entry.units += units;
    if (!entry.seen.has(row.order_id)) {
      entry.seen.add(row.order_id);
      entry.orders += 1;
    }
    byItem.set(row.catalogue_item_id, entry);
  }
  return [...byItem.values()]
    .sort((a, b) => b.orders - a.orders || b.units - a.units)
    .slice(0, limit)
    .map((entry) => ({
      catalogue_item_id: entry.catalogue_item_id,
      label: entry.label,
      code: entry.code,
      units: entry.units,
      sold_as: entry.sold_as,
      orders: entry.orders,
    }));
}

export async function getOverview(scope: DistributorScope): Promise<DistributorOverview> {
  const [profile, orders, top, shops, items] = await Promise.all([
    getProfile(scope),
    listOrders(scope, 2000),
    demand(scope),
    countRows(
      db()
        .from("shop_distributors")
        .select("shop_id", { count: "exact", head: true })
        .eq("distributor_id", scope.distributorId),
    ),
    countRows(
      db()
        .from("catalogue_items")
        .select("id", { count: "exact", head: true })
        .eq("distributor_id", scope.distributorId),
    ),
  ]);

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const live = orders.filter((order) => order.status !== "declined");
  const since = (start: Date) =>
    live.filter((order) => order.sent_at && new Date(order.sent_at) >= start);
  const total = (rows: InboxOrder[]) =>
    rows.reduce((sum, order) => sum + (order.estimated_total ?? 0), 0);

  return {
    name: profile.distributor.name,
    counts: {
      new: orders.filter((order) => order.status === "sent").length,
      in_progress: orders.filter(
        (order) => order.status === "accepted" || order.status === "dispatched",
      ).length,
      shops,
      catalogue_items: items,
    },
    month: { orders: since(monthStart).length, value: total(since(monthStart)) },
    today: { orders: since(dayStart).length, value: total(since(dayStart)) },
    waiting: orders.filter((order) => order.status === "sent").slice(0, 5),
    deliveries: orders
      .filter((order) => order.status === "accepted" || order.status === "dispatched")
      .sort((a, b) => (a.expected_date ?? "9999").localeCompare(b.expected_date ?? "9999"))
      .slice(0, 8),
    problems: orders.filter((order) => order.problem_status === "open"),
    recent: orders.slice(0, 6),
    demand: top,
  };
}
