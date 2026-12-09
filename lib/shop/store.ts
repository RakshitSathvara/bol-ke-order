import "server-only";
import type { Distributor, Unit } from "@/domain/schema";
import { signInSettings } from "@/lib/auth/passcode";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { PLACED_STATUSES, ensureDraft, getOrder } from "@/lib/orders/store";
import type { SpokenLanguage } from "@/lib/stt/language";
import { speedStats } from "./stats";
import type {
  ActivityRow,
  CatalogueAlias,
  CatalogueRow,
  OrderSummary,
  Overview,
  ShopInfo,
  TopItem,
} from "./types";
import type { ShopPatch } from "./validate";

/**
 * Data for the store's screens. Every call names the shop that is asking
 * (lib/auth/guard.ts), and nothing outside that shop or its distributors'
 * catalogues is ever returned.
 */
export type StoreScope = {
  shopId: string;
  /** The distributors the shop buys from (active links only), in the shop's order. */
  distributors: Distributor[];
  /** The shared demo shop, open to anyone with no session. */
  demo: boolean;
};

const distributorIdsOf = (scope: StoreScope) => scope.distributors.map((distributor) => distributor.id);

export class ShopError extends Error {
  constructor(readonly code: "not_found" | "conflict" | "server") {
    super(code);
    this.name = "ShopError";
  }
}

export const fail = (label: string, code?: string): never => {
  console.error(`store: ${label} failed`, code ?? "");
  throw new ShopError("server");
};

export async function getShop(scope: StoreScope): Promise<ShopInfo> {
  const [shop, distributors, pending] = await Promise.all([
    db()
      .from("shops")
      .select("id, name, owner_phone, address, language_code, languages")
      .eq("id", scope.shopId)
      .maybeSingle(),
    db().from("distributors").select("id, name, whatsapp_number, address").in("id", distributorIdsOf(scope)),
    // Read fresh, not from the guard's 30 seconds: the store's frame watches these for an answer.
    db()
      .from("shop_distributors")
      .select("status, requested_by, created_at, distributors!inner(id, name)")
      .eq("shop_id", scope.shopId)
      .in("status", ["pending", "active"])
      .order("created_at"),
  ]);
  if (shop.error) fail("shop lookup", shop.error.code);
  if (distributors.error) fail("distributor lookup", distributors.error.code);
  if (pending.error) fail("pending links", pending.error.code);
  const data = shop.data;
  if (!data) throw new ShopError("not_found");
  const byId = new Map(distributors.data!.map((row) => [row.id as string, row]));
  type Fresh = { status: string; requested_by: string | null; distributors: { id: string; name: string } };
  const links = pending.data as unknown as Fresh[];
  const named = (keep: (link: Fresh) => boolean) =>
    links.filter(keep).map((link) => ({ id: link.distributors.id, name: link.distributors.name }));
  const inScope = new Set(distributorIdsOf(scope));
  return {
    shop: {
      id: data.id,
      name: data.name,
      owner_phone: data.owner_phone,
      address: data.address,
      // The database allows only these (migration 20261130120000).
      language_code: data.language_code as SpokenLanguage,
      languages: data.languages as SpokenLanguage[],
    },
    distributors: scope.distributors
      .map((distributor) => byId.get(distributor.id))
      .filter((row) => row !== undefined)
      .map((row) => ({ id: row.id, name: row.name, whatsapp_number: row.whatsapp_number, address: row.address })),
    waiting: named((link) => link.status === "pending" && link.requested_by === "shop"),
    invited: named((link) => link.status === "pending" && link.requested_by === "distributor"),
    arriving: named((link) => link.status === "active" && !inScope.has(link.distributors.id)),
    services: {
      speech: Boolean(env().SARVAM_API_KEY),
      parsing: Boolean(env().ANTHROPIC_API_KEY),
    },
    demo: scope.demo,
    sign_in: signInSettings(env()) !== null,
  };
}

export async function updateShop(scope: StoreScope, patch: ShopPatch): Promise<ShopInfo> {
  const { error } = await db().from("shops").update(patch).eq("id", scope.shopId);
  if (error) fail("shop update", error.code);
  return getShop(scope);
}

type OrderRow = {
  id: string;
  status: OrderSummary["status"];
  created_at: string;
  sent_at: string | null;
  updated_at: string;
  estimated_total: number | string | null;
  distributor_note: string | null;
  order_lines: { needs_clarification: boolean; distributor_id: string | null }[];
  distributors: { name: string } | null;
};

function linesPerDistributor(lines: OrderRow["order_lines"]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const line of lines) {
    if (line.distributor_id) counts[line.distributor_id] = (counts[line.distributor_id] ?? 0) + 1;
  }
  return counts;
}

const toSummary = (row: OrderRow): OrderSummary => ({
  id: row.id,
  status: row.status,
  created_at: row.created_at,
  sent_at: row.sent_at,
  updated_at: row.updated_at,
  estimated_total: row.estimated_total === null ? null : Number(row.estimated_total),
  line_count: row.order_lines.length,
  open_questions: row.order_lines.filter((line) => line.needs_clarification).length,
  // The draft spans distributors, so it has none of its own.
  distributor_name: row.status === "draft" ? null : (row.distributors?.name ?? null),
  lines_per_distributor: linesPerDistributor(row.order_lines),
  distributor_note: row.distributor_note,
});

/** The shop's orders, newest first. Cancelled orders and empty drafts are left out. */
export async function listOrders(scope: StoreScope, limit = 100): Promise<OrderSummary[]> {
  const { data, error } = await db()
    .from("orders")
    .select(
      "id, status, created_at, sent_at, updated_at, estimated_total, distributor_note, order_lines(needs_clarification, distributor_id), distributors(name)",
    )
    .eq("shop_id", scope.shopId)
    .neq("status", "cancelled")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) fail("order list", error.code);
  return (data as unknown as OrderRow[])
    .map(toSummary)
    .filter((order) => order.status !== "draft" || order.line_count > 0);
}

const ITEM_COLUMNS =
  "id, distributor_id, distributor_item_code, brand, name, variant, pack_size, unit, mrp, case_size, in_stock, category, product_key, catalogue_aliases(id, alias, shop_id)";

type ItemRow = {
  id: string;
  distributor_id: string;
  distributor_item_code: string | null;
  brand: string | null;
  name: string;
  variant: string | null;
  pack_size: string | null;
  unit: string;
  mrp: number | string | null;
  case_size: number | null;
  in_stock: boolean;
  category: string | null;
  product_key: string | null;
  catalogue_aliases: { id: string; alias: string; shop_id: string | null }[];
};

/** A catalogue row as one shop sees it: shared names plus its own words. */
export function toCatalogueRow(row: ItemRow, shopId: string | null): CatalogueRow {
  const aliases: CatalogueAlias[] = row.catalogue_aliases
    .filter((alias) => alias.shop_id === null || alias.shop_id === shopId)
    .map((alias) => ({ id: alias.id, alias: alias.alias, own: alias.shop_id !== null }))
    .sort((a, b) => Number(b.own) - Number(a.own) || a.alias.localeCompare(b.alias));
  return {
    id: row.id,
    distributor_id: row.distributor_id,
    code: row.distributor_item_code,
    brand: row.brand,
    name: row.name,
    variant: row.variant,
    pack_size: row.pack_size,
    unit: row.unit as Unit,
    mrp: row.mrp === null ? null : Number(row.mrp),
    case_size: row.case_size,
    in_stock: row.in_stock,
    category: row.category,
    product_key: row.product_key,
    aliases,
  };
}

const asList = (ids: string | string[]) => (Array.isArray(ids) ? ids : [ids]);

/** One or more distributors' whole catalogues. `shopId` decides whose own words are shown. */
export async function catalogueRows(
  distributorIds: string | string[],
  shopId: string | null,
): Promise<CatalogueRow[]> {
  const { data, error } = await db()
    .from("catalogue_items")
    .select(ITEM_COLUMNS)
    .in("distributor_id", asList(distributorIds))
    .order("name")
    .order("variant", { nullsFirst: true })
    .limit(5000);
  if (error) fail("catalogue list", error.code);
  return (data as ItemRow[]).map((row) => toCatalogueRow(row, shopId));
}

export async function catalogueRow(
  distributorIds: string | string[],
  shopId: string | null,
  itemId: string,
): Promise<CatalogueRow> {
  const { data, error } = await db()
    .from("catalogue_items")
    .select(ITEM_COLUMNS)
    .eq("id", itemId)
    .in("distributor_id", asList(distributorIds))
    .maybeSingle();
  if (error) fail("catalogue item lookup", error.code);
  if (!data) throw new ShopError("not_found");
  return toCatalogueRow(data as ItemRow, shopId);
}

export const listCatalogue = (scope: StoreScope) =>
  catalogueRows(distributorIdsOf(scope), scope.shopId);

/** Adds a name this shop uses for a product. An existing word is left as it is. */
export async function addAlias(
  scope: StoreScope,
  itemId: string,
  alias: string,
): Promise<CatalogueRow> {
  const item = await catalogueRow(distributorIdsOf(scope), scope.shopId, itemId);
  if (!item.aliases.some((existing) => existing.alias === alias && existing.own)) {
    const { error } = await db()
      .from("catalogue_aliases")
      .insert({ catalogue_item_id: itemId, alias, source: "manual", shop_id: scope.shopId });
    if (error) fail("alias insert", error.code);
  }
  return catalogueRow(distributorIdsOf(scope), scope.shopId, itemId);
}

/** Removes one of this shop's own words. Names that came with the catalogue stay. */
export async function removeAlias(scope: StoreScope, aliasId: string): Promise<CatalogueRow> {
  const { data, error } = await db()
    .from("catalogue_aliases")
    .select("id, catalogue_item_id")
    .eq("id", aliasId)
    .eq("shop_id", scope.shopId)
    .maybeSingle();
  if (error) fail("alias lookup", error.code);
  if (!data) throw new ShopError("not_found");
  const removed = await db().from("catalogue_aliases").delete().eq("id", aliasId);
  if (removed.error) fail("alias delete", removed.error.code);
  return catalogueRow(distributorIdsOf(scope), scope.shopId, data.catalogue_item_id);
}

/** Recent utterances with their timings. */
export async function listActivity(scope: StoreScope, limit = 100): Promise<ActivityRow[]> {
  const { data, error } = await db()
    .from("utterances")
    .select(
      "id, created_at, transcript, language_code, heard_as, language_probability, duration_ms, stt_ms, parse_ms, orders!inner(shop_id)",
    )
    .eq("orders.shop_id", scope.shopId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) fail("activity list", error.code);
  return data!.map((row) => ({
    id: row.id,
    created_at: row.created_at,
    transcript: row.transcript,
    language_code: row.language_code,
    heard_as: row.heard_as,
    language_probability: row.language_probability,
    duration_ms: row.duration_ms,
    stt_ms: row.stt_ms,
    parse_ms: row.parse_ms,
  }));
}

/** What past orders ask for most often: a starting point for the next one. */
async function topItems(scope: StoreScope, limit = 6): Promise<TopItem[]> {
  const { data, error } = await db()
    .from("order_lines")
    .select(
      "catalogue_item_id, quantity, unit, orders!inner(shop_id, status, created_at), catalogue_items!inner(name, variant, pack_size, distributor_id)",
    )
    .eq("orders.shop_id", scope.shopId)
    .in("orders.status", PLACED_STATUSES)
    .in("catalogue_items.distributor_id", distributorIdsOf(scope))
    .limit(2000);
  if (error) fail("top items", error.code);

  type Row = {
    catalogue_item_id: string;
    quantity: number | string | null;
    unit: Unit;
    orders: { created_at: string };
    catalogue_items: { name: string; variant: string | null; pack_size: string | null };
  };
  const byItem = new Map<string, TopItem & { last_at: string }>();
  for (const row of data as unknown as Row[]) {
    const seen = byItem.get(row.catalogue_item_id);
    const quantity = row.quantity === null ? null : Number(row.quantity);
    if (!seen) {
      byItem.set(row.catalogue_item_id, {
        catalogue_item_id: row.catalogue_item_id,
        label: [row.catalogue_items.name, row.catalogue_items.variant, row.catalogue_items.pack_size]
          .filter(Boolean)
          .join(" "),
        times: 1,
        last_quantity: quantity,
        last_unit: row.unit,
        last_at: row.orders.created_at,
      });
    } else {
      seen.times += 1;
      if (row.orders.created_at > seen.last_at) {
        seen.last_at = row.orders.created_at;
        seen.last_quantity = quantity;
        seen.last_unit = row.unit;
      }
    }
  }
  return [...byItem.values()]
    .sort((a, b) => b.times - a.times || a.label.localeCompare(b.label))
    .slice(0, limit)
    .map((item) => ({
      catalogue_item_id: item.catalogue_item_id,
      label: item.label,
      times: item.times,
      last_quantity: item.last_quantity,
      last_unit: item.last_unit,
    }));
}

export async function countRows(
  query: PromiseLike<{ count: number | null; error: { code: string } | null }>,
): Promise<number> {
  const { count, error } = await query;
  if (error) fail("count", error.code);
  return count ?? 0;
}

/** Everything the store's Home screen shows, gathered in one round trip. */
export async function getOverview(scope: StoreScope): Promise<Overview> {
  const [shop, draftId, orders, activity, top, items, ownWords] = await Promise.all([
    getShop(scope),
    ensureDraft(scope.shopId),
    listOrders(scope, 200),
    listActivity(scope, 50),
    topItems(scope),
    countRows(
      db()
        .from("catalogue_items")
        .select("id", { count: "exact", head: true })
        .in("distributor_id", distributorIdsOf(scope)),
    ),
    countRows(
      db()
        .from("catalogue_aliases")
        .select("id", { count: "exact", head: true })
        .eq("shop_id", scope.shopId),
    ),
  ]);
  const draft = await getOrder(scope.shopId, draftId);

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const placed = orders.filter((order) =>
    (PLACED_STATUSES as readonly string[]).includes(order.status),
  );
  const thisMonth = placed.filter((order) => new Date(order.created_at) >= monthStart);

  return {
    shop_name: shop.shop.name,
    distributor_name: shop.distributors.map((distributor) => distributor.name).join(", "),
    draft: {
      id: draft.id,
      line_count: draft.lines.length,
      open_questions: draft.lines.filter((line) => line.clarification).length,
      estimated_total: draft.estimated_total ?? 0,
      preview: draft.lines.slice(0, 4).map((line) => ({
        label: line.label ?? line.item,
        quantity: line.quantity,
        unit: line.unit,
      })),
    },
    recent_orders: orders.filter((order) => order.status !== "draft").slice(0, 5),
    in_progress: placed.filter((order) => order.status !== "delivered").length,
    month: {
      orders: thisMonth.length,
      value: thisMonth.reduce((sum, order) => sum + (order.estimated_total ?? 0), 0),
    },
    counts: { catalogue_items: items, own_words: ownWords },
    speed: speedStats(activity),
    top_items: top,
  };
}
