import "server-only";
import { isDay, today } from "@/lib/dates";
import { db } from "@/lib/db";
import { money } from "@/lib/orders/compute";
import { FieldError, ShopError, fail } from "@/lib/shop/errors";
import { checkNote } from "@/lib/shop/validate";
import {
  balanceOf,
  orderPayment,
  type Balance,
  type OrderPayment,
  type OwedOrder,
  type PaymentEntry,
  type PaymentMethod,
  type Side,
} from "./ledger";

/**
 * The payment record a shop and an agency share. Either side writes an entry
 * and the other confirms it; until then it changes no balance. Nothing is
 * edited or deleted: a mistake gets a correction beside it.
 */

/** Who is asking: a shop, or an agency. */
export type PaymentScope = { side: "shop"; shopId: string } | { side: "distributor"; distributorId: string };

export type OrderWithPayment = OrderPayment & {
  id: string;
  sent_at: string | null;
  confirmed_at: string | null;
  status: string;
};

export type Account = Balance & {
  /** The other side: the agency on the shop's screen, the shop on the agency's. */
  id: string;
  name: string;
  orders: OrderWithPayment[];
  entries: PaymentEntry[];
  has_opening: boolean;
};

const COLUMNS =
  "id, shop_id, distributor_id, order_id, kind, amount, method, paid_on, recorded_by, status, corrects, note, created_at";

const toEntry = (row: Record<string, unknown>): PaymentEntry => ({ ...(row as PaymentEntry), amount: Number(row.amount) });

/** Every agency this shop buys from, or every shop this agency sells to, with its whole record. */
export async function listAccounts(scope: PaymentScope): Promise<Account[]> {
  const mine = scope.side === "shop" ? "shop_id" : "distributor_id";
  const other = scope.side === "shop" ? "distributor_id" : "shop_id";
  const id = scope.side === "shop" ? scope.shopId : scope.distributorId;
  const [links, orders, entries] = await Promise.all([
    db().from("shop_distributors").select("shop_id, distributor_id, created_at, shops(name), distributors(name)").eq(mine, id).order("created_at"),
    db()
      .from("orders")
      .select("id, shop_id, distributor_id, status, sent_at, confirmed_at, payable_total, disputed_total")
      .eq(mine, id)
      .in("status", ["accepted", "dispatched", "delivered"])
      .order("sent_at", { ascending: false })
      .limit(2000),
    db().from("payments").select(COLUMNS).eq(mine, id).order("created_at", { ascending: false }).limit(5000),
  ]);
  if (links.error) fail("account list", links.error.code);
  if (orders.error) fail("account orders", orders.error.code);
  if (entries.error) fail("payment list", entries.error.code);

  const all = (entries.data as Record<string, unknown>[]).map(toEntry);
  return (links.data as unknown as {
    shop_id: string;
    distributor_id: string;
    shops: { name: string };
    distributors: { name: string };
  }[]).map((link) => {
    const otherId = link[other];
    const own = all.filter((entry) => entry[other] === otherId);
    const theirs = orders.data!.filter((order) => order[other] === otherId);
    const owed: OwedOrder[] = theirs.map((order) => ({
      id: order.id,
      payable_total: order.payable_total === null ? null : Number(order.payable_total),
      disputed_total: Number(order.disputed_total),
    }));
    return {
      id: otherId,
      name: scope.side === "shop" ? link.distributors.name : link.shops.name,
      ...balanceOf(owed, own),
      orders: theirs.map((order, index) => ({
        id: order.id,
        sent_at: order.sent_at,
        confirmed_at: order.confirmed_at,
        status: order.status,
        ...orderPayment(owed[index], own),
      })),
      entries: own,
      has_opening: own.some((entry) => entry.kind === "opening" && entry.status !== "rejected"),
    };
  });
}

/** One order's payment, for the order screens. */
export async function paymentOfOrder(order: OwedOrder): Promise<OrderPayment> {
  const direct = await db().from("payments").select(COLUMNS).eq("order_id", order.id);
  if (direct.error) fail("order payments", direct.error.code);
  const entries = (direct.data as Record<string, unknown>[]).map(toEntry);
  return orderPayment(order, entries);
}

export type NewEntry = {
  /** The other side's id. */
  with: string;
  kind: "payment" | "opening";
  amount: number;
  method: PaymentMethod | null;
  paid_on: string;
  order_id: string | null;
  note: string | null;
};

/** Checks an entry as typed or spoken. Throws a FieldError that names what is wrong. */
export function checkEntry(input: unknown): NewEntry {
  const raw = (input ?? {}) as Record<string, unknown>;
  if (typeof raw.with !== "string") throw new FieldError("with");
  if (raw.kind !== "payment" && raw.kind !== "opening") throw new FieldError("kind");
  const amount = raw.amount;
  if (typeof amount !== "number" || !Number.isFinite(amount) || money(amount) <= 0 || amount > 10_000_000) {
    throw new FieldError("amount");
  }
  if (raw.kind === "payment" && raw.method !== "cash" && raw.method !== "online") throw new FieldError("method");
  const day = raw.paid_on ?? today();
  if (!isDay(day) || day > today()) throw new FieldError("paid_on");
  const note = checkNote(raw.note);
  if (note === undefined) throw new FieldError("note");
  return {
    with: raw.with,
    kind: raw.kind,
    amount: money(amount),
    method: raw.kind === "payment" ? (raw.method as PaymentMethod) : null,
    paid_on: day,
    order_id: raw.kind === "payment" && typeof raw.order_id === "string" ? raw.order_id : null,
    note,
  };
}

const pair = (scope: PaymentScope, other: string) =>
  scope.side === "shop"
    ? { shop_id: scope.shopId, distributor_id: other }
    : { shop_id: other, distributor_id: scope.distributorId };

/** Writes an entry. It counts once the other side confirms it. */
export async function recordEntry(scope: PaymentScope, entry: NewEntry): Promise<void> {
  const account = (await listAccounts(scope)).find((one) => one.id === entry.with);
  if (!account) throw new ShopError("not_found");
  if (entry.order_id && !account.orders.some((order) => order.id === entry.order_id)) throw new FieldError("order_id");
  if (entry.kind === "opening" && account.has_opening) throw new ShopError("conflict");
  const { error } = await db().from("payments").insert({
    ...pair(scope, entry.with),
    order_id: entry.order_id,
    kind: entry.kind,
    amount: entry.amount,
    method: entry.method,
    paid_on: entry.paid_on,
    recorded_by: scope.side,
    note: entry.note,
  });
  if (error) {
    if (error.code === "23505") throw new ShopError("conflict"); // the opening balance is entered once
    fail("payment insert", error.code);
  }
}

async function entryFor(scope: PaymentScope, id: string): Promise<PaymentEntry> {
  const { data, error } = await db().from("payments").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) fail("payment lookup", error.code);
  const entry = data ? toEntry(data as Record<string, unknown>) : null;
  const own = entry && (scope.side === "shop" ? entry.shop_id === scope.shopId : entry.distributor_id === scope.distributorId);
  if (!entry || !own) throw new ShopError("not_found");
  return entry;
}

/** Confirms, or refuses, an entry the other side wrote. Nobody confirms their own. */
export async function answerEntry(scope: PaymentScope, id: string, confirm: boolean): Promise<void> {
  const entry = await entryFor(scope, id);
  if (entry.recorded_by === (scope.side satisfies Side)) throw new ShopError("conflict");
  const { data, error } = await db()
    .from("payments")
    .update({ status: confirm ? "confirmed" : "rejected", answered_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "waiting")
    .select("id");
  if (error) fail("payment answer", error.code);
  if (data!.length === 0) throw new ShopError("conflict");
}

/**
 * Puts a confirmed entry right: the entry stays as it was and the difference is
 * written beside it, for the other side to confirm.
 */
export async function correctEntry(scope: PaymentScope, id: string, right: unknown, noteInput: unknown): Promise<void> {
  if (typeof right !== "number" || !Number.isFinite(right) || right < 0 || right > 10_000_000) throw new FieldError("amount");
  const note = checkNote(noteInput);
  if (note === undefined) throw new FieldError("note");
  const entry = await entryFor(scope, id);
  if (entry.kind === "correction" || entry.status !== "confirmed") throw new ShopError("conflict");
  const before = await db().from("payments").select("amount, status").eq("corrects", id);
  if (before.error) fail("correction lookup", before.error.code);
  // One correction at a time, so two cannot both be worked out from the same amount.
  if (before.data!.some((row) => row.status === "waiting")) throw new ShopError("conflict");
  const now = before.data!
    .filter((row) => row.status === "confirmed")
    .reduce((total, row) => total + Number(row.amount), entry.amount);
  const difference = money(right - now);
  if (difference === 0) throw new FieldError("amount");
  const { error } = await db().from("payments").insert({
    shop_id: entry.shop_id,
    distributor_id: entry.distributor_id,
    order_id: entry.order_id,
    kind: "correction",
    amount: difference,
    method: entry.method,
    paid_on: today(),
    recorded_by: scope.side,
    corrects: id,
    note,
  });
  if (error) fail("correction insert", error.code);
}
