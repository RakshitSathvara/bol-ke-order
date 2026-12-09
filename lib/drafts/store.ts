import "server-only";
import type { Distributor, Unit } from "@/domain/schema";
import { monthOf, dayOf, startOfDay, today } from "@/lib/dates";
import { db } from "@/lib/db";
import { priceOf, unitsPerOrderUnit } from "@/lib/orders/compute";
import { PLACED_STATUSES, addToDraft, ensureDraft, getOrder } from "@/lib/orders/store";
import { FieldError, ShopError, fail } from "@/lib/shop/errors";
import type { StoreScope } from "@/lib/shop/store";
import { stockUnitOf } from "@/lib/stock/compute";
import { listStock } from "@/lib/stock/store";
import { planMonth, type HistoryLine, type Pattern, type Reason } from "./compute";

/**
 * Monthly drafts: one for each agency, made the first time the shop opens the
 * app in a month. A draft is only a suggestion. Approving it puts its items on
 * the shop's open order; nothing is ever sent from here.
 */

export type MonthlyLine = {
  id: string;
  catalogue_item_id: string;
  label: string;
  unit: Unit;
  last_quantity: number;
  suggested: number;
  quantity: number;
  selected: boolean;
  /** Fresh goods: how much to order at a time. */
  per_order: number | null;
  reasons: Reason[];
  /** In stock at the agency, and its rate for one of this unit, now. */
  in_stock: boolean;
  rate: number | null;
  total: number | null;
  /** The same product already on the open order. */
  on_order: { quantity: number | null; unit: Unit; distributor_id: string | null } | null;
};

export type MonthlyDraft = {
  id: string;
  distributor: Distributor;
  month: string;
  status: "ready" | "approved" | "skipped";
  pattern: Pattern;
  lines: MonthlyLine[];
  total: number;
};

type CatalogueRow = {
  id: string;
  product_key: string | null;
  name: string;
  variant: string | null;
  pack_size: string | null;
  unit: Unit;
  mrp: number | string | null;
  case_size: number | null;
  box_size: number | null;
  in_stock: boolean;
};

const ITEM = "id, product_key, name, variant, pack_size, unit, mrp, case_size, box_size, in_stock";
const labelOf = (item: CatalogueRow) => [item.name, item.variant, item.pack_size].filter(Boolean).join(" ");
const keyOf = (item: CatalogueRow) => item.product_key ?? item.id;

/** The shop's placed orders of the last fifteen months, a year for the season and three months before it. */
async function readHistory(shopId: string, month: string) {
  const { data, error } = await db()
    .from("orders")
    .select(
      `id, status, distributor_id, sent_at, delivered_at, confirmed_at, order_lines(catalogue_item_id, quantity, accepted_quantity, unit, units_per, catalogue_items(${ITEM}))`,
    )
    .eq("shop_id", shopId)
    .in("status", PLACED_STATUSES)
    .gte("sent_at", startOfDay(monthOf(month, -15)).toISOString())
    .order("sent_at", { ascending: false })
    .limit(1000);
  if (error) fail("order history", error.code);
  const items = new Map<string, CatalogueRow>();
  const lines: HistoryLine[] = [];
  const coming: HistoryLine[] = [];
  for (const order of data as unknown as {
    id: string;
    status: string;
    distributor_id: string;
    sent_at: string;
    delivered_at: string | null;
    confirmed_at: string | null;
    order_lines: {
      catalogue_item_id: string | null;
      quantity: number | string | null;
      accepted_quantity: number | string | null;
      unit: Unit;
      units_per: number | string | null;
      catalogue_items: CatalogueRow | null;
    }[];
  }[]) {
    const arrived = order.status === "delivered" && (order.confirmed_at !== null || order.delivered_at === null);
    for (const line of order.order_lines) {
      const item = line.catalogue_items;
      if (!item || !line.catalogue_item_id) continue;
      const unitsPer = line.units_per === null ? unitsPerOrderUnit(line.unit, item) : Number(line.units_per);
      const quantity = Number(line.accepted_quantity ?? line.quantity ?? 0);
      if (unitsPer === null || quantity <= 0) continue;
      items.set(keyOf(item), item);
      const entry: HistoryLine = {
        order_id: order.id,
        day: dayOf(order.sent_at),
        distributor_id: order.distributor_id,
        catalogue_item_id: line.catalogue_item_id,
        key: keyOf(item),
        unit: line.unit,
        quantity,
        units_per: unitsPer,
      };
      lines.push(entry);
      if (!arrived) coming.push(entry);
    }
  }
  return { lines, coming, items };
}

/** What customers bought in each whole month since the shop's first bill, in stock units, by shop item. */
async function readSales(shopId: string, month: string) {
  const first = await db()
    .from("stock_moves")
    .select("created_at")
    .eq("shop_id", shopId)
    .eq("reason", "sale")
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (first.error) fail("first sale", first.error.code);
  if (!first.data) return null;
  const firstMonth = monthOf(dayOf(first.data.created_at));
  const sold = new Map<string, number>();
  // Only months after the first: that one may be half recorded.
  if (monthOf(firstMonth, 1) < month) {
    const { data, error } = await db()
      .from("stock_moves")
      .select("shop_item_id, change, created_at")
      .eq("shop_id", shopId)
      .in("reason", ["sale", "return"])
      .gte("created_at", startOfDay(monthOf(month, -3)).toISOString())
      .lt("created_at", startOfDay(month).toISOString())
      .limit(50_000);
    if (error) fail("sales history", error.code);
    for (const move of data!) {
      const at = `${move.shop_item_id} ${monthOf(dayOf(move.created_at))}`;
      sold.set(at, (sold.get(at) ?? 0) - Number(move.change));
    }
  }
  return { firstMonth, sold };
}

const sumOf = (lines: HistoryLine[], key: string) =>
  lines.filter((line) => line.key === key).reduce((sum, line) => sum + line.quantity * line.units_per, 0);

// An agency with nothing ordered from it has no draft; that is not worked out again on every call.
const LOOK_AGAIN_MS = 10 * 60_000;
const looked = new Map<string, number>();

/** Makes this month's drafts if they are not there yet. Two calls at once make one set. */
export async function ensureMonthlyDrafts(scope: StoreScope, now: Date = new Date()): Promise<void> {
  const month = monthOf(today(now));
  const seen = looked.get(`${scope.shopId} ${month}`);
  if (seen && now.getTime() - seen < LOOK_AGAIN_MS) return;
  const existing = await db().from("monthly_drafts").select("distributor_id").eq("shop_id", scope.shopId).eq("month", month);
  if (existing.error) fail("monthly draft lookup", existing.error.code);
  const have = new Set(existing.data!.map((row) => row.distributor_id));
  if (scope.distributors.every((distributor) => have.has(distributor.id))) return;

  const [history, sales, stock] = await Promise.all([
    readHistory(scope.shopId, month),
    readSales(scope.shopId, month),
    listStock(scope.shopId),
  ]);
  const shopItem = new Map(stock.flatMap((item) => (item.product_key ? [[item.product_key, item] as const] : [])));
  // The shop counts in pieces; the agency may sell in something else.
  const perSellingUnit = (key: string) => stockUnitOf(history.items.get(key)!).per;

  const plans = planMonth({
    month,
    history: history.lines,
    labelOf: (key) => labelOf(history.items.get(key)!),
    soldIn: (key, which) => {
      const item = shopItem.get(key);
      if (!item || !sales || which <= sales.firstMonth) return null;
      return (sales.sold.get(`${item.id} ${which}`) ?? 0) / perSellingUnit(key);
    },
    inShop: (key) => {
      const item = shopItem.get(key);
      return item?.counted ? item.quantity / perSellingUnit(key) : null;
    },
    onTheWay: (key) => sumOf(history.coming, key),
    orderedAlready: (key) => sumOf(history.lines.filter((line) => line.day >= month || history.coming.includes(line)), key),
  });

  for (const distributor of scope.distributors) {
    const plan = plans.get(distributor.id);
    if (!plan || have.has(distributor.id)) continue;
    const { error } = await db().rpc("create_monthly_draft", {
      p_shop_id: scope.shopId,
      p_distributor_id: distributor.id,
      p_month: month,
      p_pattern: plan.pattern,
      p_lines: plan.lines,
    });
    if (error) fail("monthly draft insert", error.code);
  }
  looked.set(`${scope.shopId} ${month}`, now.getTime());
}

type DraftRow = {
  id: string;
  distributor_id: string;
  month: string;
  status: MonthlyDraft["status"];
  pattern: Pattern;
  monthly_draft_lines: {
    id: string;
    line_index: number;
    catalogue_item_id: string;
    unit: Unit;
    last_quantity: number | string;
    suggested: number | string;
    quantity: number | string;
    selected: boolean;
    per_order: number | string | null;
    reasons: Reason[];
    catalogue_items: CatalogueRow;
  }[];
};

/** This month's drafts, with the stock and the rates of this moment. */
export async function listMonthlyDrafts(scope: StoreScope): Promise<MonthlyDraft[]> {
  await ensureMonthlyDrafts(scope);
  const [drafts, order] = await Promise.all([
    db()
      .from("monthly_drafts")
      .select(
        `id, distributor_id, month, status, pattern, monthly_draft_lines(id, line_index, catalogue_item_id, unit, last_quantity, suggested, quantity, selected, per_order, reasons, catalogue_items(${ITEM}))`,
      )
      .eq("shop_id", scope.shopId)
      .eq("month", monthOf(today())),
    ensureDraft(scope.shopId).then((id) => getOrder(scope.shopId, id)),
  ]);
  if (drafts.error) fail("monthly draft list", drafts.error.code);
  const onOrderIds = order.lines.flatMap((line) => line.catalogue_item_id ?? []);
  const onOrder = new Map<string, string>(); // catalogue id -> product key
  if (onOrderIds.length > 0) {
    const rows = await db().from("catalogue_items").select("id, product_key").in("id", onOrderIds);
    if (rows.error) fail("order product lookup", rows.error.code);
    for (const row of rows.data!) onOrder.set(row.id, row.product_key ?? row.id);
  }

  return scope.distributors.flatMap((distributor) =>
    (drafts.data as unknown as DraftRow[])
      .filter((row) => row.distributor_id === distributor.id)
      .map((row) => {
        const lines = [...row.monthly_draft_lines]
          .sort((a, b) => a.line_index - b.line_index)
          .map((line): MonthlyLine => {
            const item = line.catalogue_items;
            const price = item.mrp === null ? null : Number(item.mrp);
            const unitsPer = unitsPerOrderUnit(line.unit, item);
            const quantity = Number(line.quantity);
            const same = order.lines.find((one) => onOrder.get(one.catalogue_item_id ?? "") === keyOf(item));
            return {
              id: line.id,
              catalogue_item_id: line.catalogue_item_id,
              label: labelOf(item),
              unit: line.unit,
              last_quantity: Number(line.last_quantity),
              suggested: Number(line.suggested),
              quantity,
              selected: line.selected,
              per_order: line.per_order === null ? null : Number(line.per_order),
              reasons: line.reasons,
              in_stock: item.in_stock,
              rate: priceOf(1, unitsPer, price),
              total: priceOf(quantity, unitsPer, price),
              on_order: same ? { quantity: same.quantity, unit: same.unit, distributor_id: same.distributor_id } : null,
            };
          });
        return {
          id: row.id,
          distributor,
          month: row.month,
          status: row.status,
          pattern: row.pattern,
          lines,
          total: lines.filter((line) => line.selected).reduce((sum, line) => sum + (line.total ?? 0), 0),
        };
      }),
  );
}

async function draftOf(scope: StoreScope, id: string): Promise<MonthlyDraft> {
  const draft = (await listMonthlyDrafts(scope)).find((one) => one.id === id);
  if (!draft) throw new ShopError("not_found");
  return draft;
}

/** Changes one line: how much, and whether it is wanted at all. */
export async function changeMonthlyLine(
  scope: StoreScope,
  draftId: string,
  lineId: string,
  patch: { quantity?: unknown; selected?: unknown },
): Promise<void> {
  const draft = await draftOf(scope, draftId);
  if (!draft.lines.some((line) => line.id === lineId)) throw new ShopError("not_found");
  if (draft.status !== "ready") throw new ShopError("conflict");
  const change: { quantity?: number; selected?: boolean } = {};
  if (patch.quantity !== undefined) {
    const quantity = patch.quantity;
    if (typeof quantity !== "number" || !(quantity > 0) || quantity > 10_000) throw new FieldError("quantity");
    change.quantity = quantity;
    change.selected = true;
  }
  if (patch.selected !== undefined) {
    if (typeof patch.selected !== "boolean") throw new FieldError("selected");
    change.selected = patch.selected;
  }
  if (Object.keys(change).length === 0) throw new FieldError("quantity");
  const { error } = await db().from("monthly_draft_lines").update(change).eq("id", lineId).eq("draft_id", draftId);
  if (error) fail("monthly line update", error.code);
}

const setStatus = async (id: string, from: MonthlyDraft["status"], to: MonthlyDraft["status"]): Promise<void> => {
  const { data, error } = await db()
    .from("monthly_drafts")
    .update({ status: to, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", from)
    .select("id");
  if (error) fail("monthly draft status", error.code);
  if (data!.length === 0) throw new ShopError("conflict");
};

/** Not this month; `undo` brings it back. */
export async function skipMonthlyDraft(scope: StoreScope, id: string, undo = false): Promise<void> {
  await draftOf(scope, id);
  await setStatus(id, undo ? "skipped" : "ready", undo ? "ready" : "skipped");
}

/** For an item already on the order: keep the order's quantity, or take the draft's. */
export type Choice = "order" | "draft";

/**
 * Puts the draft's wanted items on the open order, where the shop sends them as
 * any other. An item already there needs a choice between the two quantities;
 * without one nothing is moved and the ids still to choose come back. Fresh
 * goods go on one order's worth at a time.
 */
export async function approveMonthlyDraft(
  scope: StoreScope,
  id: string,
  choices: Record<string, unknown>,
): Promise<{ choose: string[]; added: number }> {
  const draft = await draftOf(scope, id);
  if (draft.status !== "ready") throw new ShopError("conflict");
  const wanted = draft.lines.filter((line) => line.selected && line.quantity > 0);
  if (wanted.length === 0) throw new FieldError("lines");
  const choose = wanted.filter((line) => line.on_order && choices[line.id] !== "order" && choices[line.id] !== "draft");
  if (choose.length > 0) return { choose: choose.map((line) => line.id), added: 0 };
  const going = wanted.filter((line) => !line.on_order || choices[line.id] === "draft");
  await setStatus(id, "ready", "approved");
  try {
    if (going.length > 0) await putOnOrder(scope, going);
  } catch (error) {
    // Nothing reached the order, so the draft is still to be approved.
    await setStatus(id, "approved", "ready");
    throw error;
  }
  return { choose: [], added: going.length };
}

async function putOnOrder(scope: StoreScope, lines: MonthlyLine[]): Promise<void> {
  // A product already on the order from another agency keeps that agency: the shop chose it.
  const order = await getOrder(scope.shopId, await ensureDraft(scope.shopId));
  const keys = new Map<string, string>();
  const ids = [...lines.map((line) => line.catalogue_item_id), ...order.lines.flatMap((line) => line.catalogue_item_id ?? [])];
  const rows = await db().from("catalogue_items").select("id, product_key").in("id", ids);
  if (rows.error) fail("draft product lookup", rows.error.code);
  for (const row of rows.data!) keys.set(row.id, row.product_key ?? row.id);
  await addToDraft(
    scope.shopId,
    lines.map((line) => {
      const there = line.on_order
        ? order.lines.find((one) => one.catalogue_item_id && keys.get(one.catalogue_item_id) === keys.get(line.catalogue_item_id))
        : undefined;
      return {
        catalogue_item_id: there?.catalogue_item_id ?? line.catalogue_item_id,
        quantity: line.per_order ? Math.min(line.per_order, line.quantity) : line.quantity,
        unit: line.unit,
        replace: true,
      };
    }),
  );
}

/** One more order's worth of a fresh item from an approved draft. */
export async function addFreshAgain(scope: StoreScope, id: string, lineId: string): Promise<void> {
  const draft = await draftOf(scope, id);
  const line = draft.lines.find((one) => one.id === lineId);
  if (!line || line.per_order === null || draft.status !== "approved" || line.on_order) throw new ShopError("conflict");
  await putOnOrder(scope, [line]);
}
