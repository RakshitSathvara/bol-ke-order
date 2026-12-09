import "server-only";
import { addDays, startOfDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { money } from "@/lib/orders/compute";
import { FieldError, ShopError, fail } from "@/lib/shop/errors";
import { amount, availability, billTotal, type Availability } from "./compute";
import { similarTo } from "./similar";
import { listStock, type ShopItem } from "./store";

/**
 * Customers' bills. One is open at a time; its items come from what the
 * shopkeeper says, and everything else (what is in stock, the prices, the total)
 * from here. Nothing leaves the stock until the bill is closed. Paid for at
 * once, in cash or online: there is no credit.
 */

export type BillLine = {
  id: string;
  shop_item_id: string | null;
  label: string;
  unit: string;
  asked: number;
  /** What the customer gets and pays for. */
  quantity: number;
  state: Availability;
  selling_price: number | null;
  total: number;
  returned: number;
  /** Something like it that is in stock, when this is finished. */
  similar: { id: string; label: string; selling_price: number | null } | null;
};

export type Bill = {
  id: string;
  status: "open" | "closed" | "cancelled";
  payment_method: "cash" | "online" | null;
  total: number;
  created_at: string;
  closed_at: string | null;
  lines: BillLine[];
};

const LINES = "id, line_index, shop_item_id, label, asked, quantity, unit, selling_price, returned";
const COLUMNS = `id, status, payment_method, total, created_at, closed_at, bill_lines(${LINES})`;

type LineRow = {
  id: string;
  line_index: number;
  shop_item_id: string | null;
  label: string;
  asked: number | string;
  quantity: number | string;
  unit: string;
  selling_price: number | string | null;
  returned: number | string;
};

type BillRow = Omit<Bill, "lines" | "total"> & { total: number | string; bill_lines: LineRow[] };

/** An open bill is shown with today's stock and prices; a closed one as it was sold. */
function toBill(row: BillRow, stock: ShopItem[]): Bill {
  const open = row.status === "open";
  const inStock = stock.filter((item) => item.quantity > 0 && item.selling_price !== null);
  const onBill = new Set(row.bill_lines.map((line) => line.shop_item_id));
  const lines = [...row.bill_lines]
    .sort((a, b) => a.line_index - b.line_index)
    .map((line): BillLine => {
      const item = stock.find((one) => one.id === line.shop_item_id);
      const asked = Number(line.asked);
      const given = open ? availability(asked, item?.quantity ?? 0) : null;
      const quantity = given?.quantity ?? Number(line.quantity);
      const price = open ? (item?.selling_price ?? null) : line.selling_price === null ? null : Number(line.selling_price);
      const state = given?.state ?? (quantity === 0 ? "finished" : quantity < asked ? "less" : "available");
      const like =
        open && state === "finished"
          ? similarTo(
              { id: item?.id ?? line.id, label: line.label, brand: item?.brand ?? null },
              inStock.filter((one) => !onBill.has(one.id)),
            )
          : null;
      return {
        id: line.id,
        shop_item_id: line.shop_item_id,
        label: line.label,
        unit: line.unit,
        asked,
        quantity,
        state,
        selling_price: price,
        total: money(quantity * (price ?? 0)),
        returned: Number(line.returned),
        similar: like && { id: like.id, label: like.label, selling_price: like.selling_price },
      };
    });
  return {
    id: row.id,
    status: row.status,
    payment_method: row.payment_method,
    total: open ? billTotal(lines) : Number(row.total),
    created_at: row.created_at,
    closed_at: row.closed_at,
    lines,
  };
}

async function openRow(shopId: string): Promise<BillRow | null> {
  const { data, error } = await db().from("bills").select(COLUMNS).eq("shop_id", shopId).eq("status", "open").maybeSingle();
  if (error) fail("open bill", error.code);
  return data as unknown as BillRow | null;
}

/** The customer being served now, if there is one. */
export async function openBill(shopId: string): Promise<Bill | null> {
  const row = await openRow(shopId);
  return row ? toBill(row, await listStock(shopId)) : null;
}

/** A new customer. The bill already open, if there is one, is kept. */
async function ensureBill(shopId: string): Promise<BillRow> {
  const existing = await openRow(shopId);
  if (existing) return existing;
  const made = await db().from("bills").insert({ shop_id: shopId });
  if (made.error && made.error.code !== "23505") fail("bill insert", made.error.code);
  return (await openRow(shopId))!;
}

export type BillChange = {
  /** The shop's own item, or null for one it does not keep. */
  item_id: string | null;
  label: string;
  op: "add" | "set" | "remove";
  /** In the item's own unit. Not needed to remove. */
  quantity: number;
};

/** Changes the open bill, starting one if there is none. */
export async function changeBill(shopId: string, changes: BillChange[]): Promise<Bill> {
  const stock = await listStock(shopId);
  const row = await ensureBill(shopId);
  const lines = [...row.bill_lines].sort((a, b) => a.line_index - b.line_index);
  let next = (lines.at(-1)?.line_index ?? -1) + 1;
  for (const change of changes) {
    const item = stock.find((one) => one.id === change.item_id);
    const label = (item?.label ?? change.label).trim().slice(0, 200);
    if (label === "") throw new FieldError("item");
    const at = lines.findIndex((line) =>
      item ? line.shop_item_id === item.id : line.shop_item_id === null && line.label.toLowerCase() === label.toLowerCase(),
    );
    if (change.op === "remove") {
      if (at === -1) continue;
      const gone = await db().from("bill_lines").delete().eq("id", lines[at].id);
      if (gone.error) fail("bill line delete", gone.error.code);
      lines.splice(at, 1);
      continue;
    }
    const asked = amount(change.quantity + (change.op === "add" && at !== -1 ? Number(lines[at].asked) : 0));
    if (!(asked > 0) || asked > 100_000) throw new FieldError("quantity");
    const values = {
      asked,
      quantity: availability(asked, item?.quantity ?? 0).quantity,
      selling_price: item?.selling_price ?? null,
    };
    const saved =
      at === -1
        ? await db()
            .from("bill_lines")
            .insert({ ...values, bill_id: row.id, line_index: next++, shop_item_id: item?.id ?? null, label, unit: item?.unit ?? "piece" })
            .select(LINES)
            .single()
        : await db().from("bill_lines").update(values).eq("id", lines[at].id).select(LINES).single();
    if (saved.error) fail("bill line save", saved.error.code);
    const line = saved.data as unknown as LineRow;
    if (at === -1) lines.push(line);
    else lines[at] = line;
  }
  return toBill({ ...row, bill_lines: lines }, stock);
}

/**
 * Closes the open bill: the sale is saved and the stock goes down. `total` is
 * what the customer was told; if a price or the stock has changed since, nothing
 * is sold and the bill comes back with the new total to be told again.
 */
export async function closeBill(
  shopId: string,
  method: unknown,
  total: unknown,
): Promise<{ bill: Bill; changed: boolean }> {
  if (method !== "cash" && method !== "online") throw new FieldError("method");
  const bill = await openBill(shopId);
  if (!bill) throw new ShopError("conflict");
  if (bill.lines.some((line) => line.quantity > 0 && line.selling_price === null)) throw new FieldError("selling_price");
  if (!bill.lines.some((line) => line.quantity > 0)) throw new FieldError("items");
  if (total !== bill.total) return { bill, changed: true };

  // The lines as they were just shown: the database fixes these when it closes.
  for (const line of bill.lines) {
    const saved = await db()
      .from("bill_lines")
      .update({ quantity: line.quantity, selling_price: line.selling_price })
      .eq("id", line.id);
    if (saved.error) fail("bill line refresh", saved.error.code);
  }
  const { error } = await db().rpc("close_bill", { p_bill_id: bill.id, p_method: method });
  if (error) {
    // Sold or removed somewhere else in between: told again with what there is now.
    if (error.code === "P0003") return { bill: (await openBill(shopId)) ?? bill, changed: true };
    if (error.code === "P0002") throw new ShopError("conflict");
    fail("bill close", error.code);
  }
  return { bill: await getBill(shopId, bill.id), changed: false };
}

export async function getBill(shopId: string, id: string): Promise<Bill> {
  const { data, error } = await db().from("bills").select(COLUMNS).eq("shop_id", shopId).eq("id", id).maybeSingle();
  if (error) fail("bill lookup", error.code);
  if (!data) throw new ShopError("not_found");
  const row = data as unknown as BillRow;
  return toBill(row, row.status === "open" ? await listStock(shopId) : []);
}

/** The bills closed on one day, newest first, with those cancelled since. */
export async function billsOn(shopId: string, day: string): Promise<Bill[]> {
  const { data, error } = await db()
    .from("bills")
    .select(COLUMNS)
    .eq("shop_id", shopId)
    .gte("closed_at", startOfDay(day).toISOString())
    .lt("closed_at", startOfDay(addDays(day, 1)).toISOString())
    .order("closed_at", { ascending: false })
    .limit(1000);
  if (error) fail("bill list", error.code);
  return (data as unknown as BillRow[]).map((row) => toBill(row, []));
}

/** Cancels a bill. Goods of a closed one go back on the shelf and the day's accounts are put right. */
export async function cancelBill(shopId: string, id: string): Promise<void> {
  await getBill(shopId, id);
  const { error } = await db().rpc("cancel_bill", { p_bill_id: id });
  if (error) {
    if (error.code === "P0002") throw new ShopError("conflict");
    fail("bill cancel", error.code);
  }
}

/** Goods a customer brought back: good ones return to the shelf, others are a loss. */
export async function returnGoods(
  shopId: string,
  billId: string,
  lineId: string,
  quantity: unknown,
  good: boolean,
): Promise<Bill> {
  const bill = await getBill(shopId, billId);
  const line = bill.lines.find((one) => one.id === lineId);
  if (!line || bill.status !== "closed") throw new ShopError("not_found");
  if (typeof quantity !== "number" || !(quantity > 0) || quantity > line.quantity - line.returned) {
    throw new FieldError("quantity");
  }
  const { error } = await db().rpc("return_goods", { p_line_id: lineId, p_quantity: amount(quantity), p_good: good });
  if (error) {
    if (error.code === "P0002") throw new ShopError("conflict");
    fail("goods return", error.code);
  }
  return getBill(shopId, billId);
}
