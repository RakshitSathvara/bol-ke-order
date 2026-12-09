import { money } from "@/lib/orders/compute";

/**
 * What a shop owes an agency, worked out from the goods it confirmed and the
 * payments both sides agree on. Pure, so it is unit-tested. This is a record
 * only: the app never moves money.
 */

export type Side = "shop" | "distributor";
export type PaymentKind = "payment" | "opening" | "correction";
export type PaymentStatus = "waiting" | "confirmed" | "rejected";
export type PaymentMethod = "cash" | "online";

export type PaymentEntry = {
  id: string;
  distributor_id: string;
  shop_id: string;
  order_id: string | null;
  kind: PaymentKind;
  amount: number;
  method: PaymentMethod | null;
  /** yyyy-mm-dd */
  paid_on: string;
  recorded_by: Side;
  status: PaymentStatus;
  /** The entry a correction puts right. */
  corrects: string | null;
  note: string | null;
  created_at: string;
};

export type OwedOrder = {
  id: string;
  /** Null until the shop confirmed the delivery: nothing is owed before that. */
  payable_total: number | null;
  disputed_total: number;
};

export type PayState = "unpaid" | "part" | "paid";
export type OrderPayment = { state: PayState; payable: number; paid: number; left: number; disputed: number };

/** Does this entry, or the one it corrects, put money towards what is owed? */
const isPayment = (entry: PaymentEntry, byId: ReadonlyMap<string, PaymentEntry>): boolean =>
  entry.kind === "payment" || (entry.kind === "correction" && byId.get(entry.corrects ?? "")?.kind === "payment");

/** The order an entry counts for: a correction counts where its entry does. */
const orderOf = (entry: PaymentEntry, byId: ReadonlyMap<string, PaymentEntry>): string | null =>
  entry.kind === "correction" ? (byId.get(entry.corrects ?? "")?.order_id ?? null) : entry.order_id;

const indexOf = (entries: PaymentEntry[]) => new Map(entries.map((entry) => [entry.id, entry]));
/** Only what both sides agree on counts: an unconfirmed payment changes nothing. */
const agreed = (entries: PaymentEntry[]) => entries.filter((entry) => entry.status === "confirmed");
const sum = (entries: PaymentEntry[]) => money(entries.reduce((total, entry) => total + entry.amount, 0));

/** One order's payment: what is owed for it, what was paid, what is left. */
export function orderPayment(order: OwedOrder, entries: PaymentEntry[]): OrderPayment {
  const byId = indexOf(entries);
  const paid = sum(agreed(entries).filter((entry) => isPayment(entry, byId) && orderOf(entry, byId) === order.id));
  const payable = order.payable_total ?? 0;
  const left = Math.max(0, money(payable - paid));
  const state: PayState = order.payable_total !== null && left === 0 ? "paid" : paid > 0 ? "part" : "unpaid";
  return { state, payable, paid, left, disputed: order.disputed_total };
}

export type Balance = {
  /** What is still owed; less than zero when the shop has paid in advance. */
  balance: number;
  opening: number;
  goods: number;
  paid: number;
  /** Goods reported as a problem and not agreed yet: in neither the goods nor the balance. */
  disputed: number;
  /** Payments one side recorded and the other has not confirmed. */
  waiting: number;
};

/** Everything between one shop and one agency. */
export function balanceOf(orders: OwedOrder[], entries: PaymentEntry[]): Balance {
  const byId = indexOf(entries);
  const counted = agreed(entries);
  const opening = sum(counted.filter((entry) => !isPayment(entry, byId)));
  const paid = sum(counted.filter((entry) => isPayment(entry, byId)));
  const goods = money(orders.reduce((total, order) => total + (order.payable_total ?? 0), 0));
  return {
    opening,
    goods,
    paid,
    balance: money(opening + goods - paid),
    disputed: money(orders.reduce((total, order) => total + order.disputed_total, 0)),
    waiting: sum(entries.filter((entry) => entry.status === "waiting" && isPayment(entry, byId))),
  };
}
