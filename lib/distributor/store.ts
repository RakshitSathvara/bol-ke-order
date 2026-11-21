import "server-only";
import { hashPassword } from "@/lib/auth/password.mjs";
import type { Unit } from "@/domain/schema";
import { db } from "@/lib/db";
import { unitsPerOrderUnit } from "@/lib/orders/compute";
import {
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
 * asking (from its session); another distributor's shops, orders and catalogue
 * are never returned.
 */
export type DistributorScope = { distributorId: string; loginId: string; name: string };

const INBOX: InboxStatus[] = ["sent", "accepted", "dispatched", "delivered", "declined"];

export async function getProfile(scope: DistributorScope): Promise<DistributorProfile> {
  const { data, error } = await db()
    .from("distributors")
    .select("id, name, whatsapp_number")
    .eq("id", scope.distributorId)
    .maybeSingle();
  if (error) fail("distributor lookup", error.code);
  if (!data) throw new ShopError("not_found");
  return { distributor: data, account: { login_id: scope.loginId, name: scope.name } };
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

type OrderRow = {
  id: string;
  status: InboxStatus;
  shop_id: string;
  sent_at: string | null;
  updated_at: string;
  estimated_total: number | string | null;
  shops: { name: string; owner_phone?: string | null };
  order_lines: { line_index: number }[];
};

const toInbox = (row: OrderRow): InboxOrder => ({
  id: row.id,
  status: row.status,
  shop_id: row.shop_id,
  shop_name: row.shops.name,
  sent_at: row.sent_at,
  updated_at: row.updated_at,
  estimated_total: row.estimated_total === null ? null : Number(row.estimated_total),
  line_count: row.order_lines.length,
});

/** Orders placed with this distributor, newest first. Drafts never appear. */
export async function listOrders(scope: DistributorScope, limit = 200): Promise<InboxOrder[]> {
  const { data, error } = await db()
    .from("orders")
    .select(
      "id, status, shop_id, sent_at, updated_at, estimated_total, shops!inner(name, distributor_id), order_lines(line_index)",
    )
    .eq("shops.distributor_id", scope.distributorId)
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
      "id, status, shop_id, sent_at, updated_at, estimated_total, distributor_note, shops!inner(name, owner_phone, distributor_id), order_lines(line_index, item, variant, pack_size, quantity, unit, catalogue_item_id, catalogue_items(distributor_item_code, name, variant, pack_size, unit, mrp, case_size))",
    )
    .eq("id", orderId)
    .eq("shops.distributor_id", scope.distributorId)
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
    catalogue_items: {
      distributor_item_code: string | null;
      name: string;
      variant: string | null;
      pack_size: string | null;
      unit: Unit;
      mrp: number | string | null;
      case_size: number | null;
    } | null;
  };
  const row = data as unknown as OrderRow & { distributor_note: string | null; order_lines: LineRow[] };

  const lines: InboxLine[] = [...row.order_lines]
    .sort((a, b) => a.line_index - b.line_index)
    .map((line) => {
      const item = line.catalogue_items;
      const quantity = line.quantity === null ? null : Number(line.quantity);
      const units =
        item && quantity !== null ? quantity * unitsPerOrderUnit(line.unit, item.case_size) : null;
      const mrp = item?.mrp === null || item?.mrp === undefined ? null : Number(item.mrp);
      return {
        label: item
          ? [item.name, item.variant, item.pack_size].filter(Boolean).join(" ")
          : [line.item, line.variant, line.pack_size].filter(Boolean).join(" "),
        code: item?.distributor_item_code ?? null,
        matched: item !== null,
        quantity,
        unit: line.unit,
        units,
        sold_as: item?.unit ?? null,
        mrp,
        line_total: units !== null && mrp !== null ? Math.round(units * mrp * 100) / 100 : null,
      };
    });

  return {
    ...toInbox(row),
    shop_phone: row.shops.owner_phone ?? null,
    distributor_note: row.distributor_note,
    estimated_total: lines.reduce((sum, line) => sum + (line.line_total ?? 0), 0),
    lines,
  };
}

/**
 * Moves an order one step: accept or decline a new one, dispatch an accepted
 * one, deliver a dispatched one. The update only applies from the expected
 * status, so two people clicking at once cannot both succeed.
 */
export async function actOnOrder(
  scope: DistributorScope,
  orderId: string,
  action: OrderAction,
  note: string | null,
): Promise<InboxOrderDetail> {
  await getOrder(scope, orderId); // 404 unless it is this distributor's
  const { from, to } = transitionFor(action);
  const change: Record<string, unknown> = { status: to, updated_at: new Date().toISOString() };
  if (note !== null || action === "accept" || action === "decline") change.distributor_note = note;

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
  const [shops, accounts, orders] = await Promise.all([
    db()
      .from("shops")
      .select("id, name, owner_phone")
      .eq("distributor_id", scope.distributorId)
      .order("name"),
    db()
      .from("accounts")
      .select("shop_id, login_id, last_login_at")
      .eq("distributor_id", scope.distributorId)
      .eq("role", "store"),
    listOrders(scope, 2000),
  ]);
  if (shops.error) fail("shop list", shops.error.code);
  if (accounts.error) fail("shop accounts", accounts.error.code);

  return shops.data!.map((shop) => {
    const account = accounts.data!.find((row) => row.shop_id === shop.id);
    const placed = orders.filter((order) => order.shop_id === shop.id && order.status !== "declined");
    return {
      id: shop.id,
      name: shop.name,
      owner_phone: shop.owner_phone,
      login_id: account?.login_id ?? null,
      last_login_at: account?.last_login_at ?? null,
      orders: placed.length,
      value: placed.reduce((sum, order) => sum + (order.estimated_total ?? 0), 0),
      last_order_at: placed[0]?.sent_at ?? null,
    };
  });
}

/** Adds a shop and the login its owner will use on the store site. */
export async function addShop(
  scope: DistributorScope,
  shop: NewShop,
  loginId: string,
  password: string,
): Promise<ShopRow> {
  const taken = await db().from("accounts").select("id").eq("login_id", loginId).maybeSingle();
  if (taken.error) fail("login lookup", taken.error.code);
  if (taken.data) throw new ShopError("conflict");

  const created = await db()
    .from("shops")
    .insert({ ...shop, distributor_id: scope.distributorId })
    .select("id")
    .single();
  if (created.error) fail("shop insert", created.error.code);
  const shopId = created.data!.id as string;

  const account = await db().from("accounts").insert({
    role: "store",
    login_id: loginId,
    password_hash: hashPassword(password),
    display_name: shop.name,
    shop_id: shopId,
    distributor_id: scope.distributorId,
  });
  if (account.error) {
    // Do not leave a shop nobody can sign in to.
    await db().from("shops").delete().eq("id", shopId);
    if (account.error.code === "23505") throw new ShopError("conflict");
    fail("shop account insert", account.error.code);
  }
  return (await listShops(scope)).find((row) => row.id === shopId)!;
}

/** Sets a new password for one of this distributor's shops and clears any lock. */
export async function resetShopPassword(
  scope: DistributorScope,
  shopId: string,
  password: string,
): Promise<void> {
  const updated = await db()
    .from("accounts")
    .update({ password_hash: hashPassword(password), failed_attempts: 0, locked_until: null })
    .eq("shop_id", shopId)
    .eq("distributor_id", scope.distributorId)
    .eq("role", "store")
    .select("id");
  if (updated.error) fail("shop password reset", updated.error.code);
  if (updated.data!.length === 0) throw new ShopError("not_found");
}

// --- Dashboard -------------------------------------------------------------

async function demand(scope: DistributorScope, limit = 8): Promise<DemandRow[]> {
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { data, error } = await db()
    .from("order_lines")
    .select(
      "order_id, quantity, unit, catalogue_item_id, orders!inner(status, sent_at), catalogue_items!inner(distributor_item_code, name, variant, pack_size, unit, case_size, distributor_id)",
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
    catalogue_item_id: string;
    catalogue_items: {
      distributor_item_code: string | null;
      name: string;
      variant: string | null;
      pack_size: string | null;
      unit: Unit;
      case_size: number | null;
    };
  };
  const byItem = new Map<string, DemandRow & { seen: Set<string> }>();
  for (const row of data as unknown as Row[]) {
    const item = row.catalogue_items;
    const units = (row.quantity === null ? 0 : Number(row.quantity)) *
      unitsPerOrderUnit(row.unit, item.case_size);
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
        .from("shops")
        .select("id", { count: "exact", head: true })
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
    recent: orders.slice(0, 6),
    demand: top,
  };
}
