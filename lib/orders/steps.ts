import type { OrderStatus, OrderView } from "@/domain/schema";

/**
 * A placed order's steps after it is sent: accepted with a delivery date,
 * dispatched, delivered, checked by the shop. Read the same way by both sites.
 */
export const ORDER_STEP_COLUMNS =
  "estimated_total, accepted_total, expected_date, first_expected_date, accepted_at, dispatched_at, delivered_at, confirmed_at, problem_status, problem_reply, payable_total, disputed_total";

export type OrderStepRow = {
  estimated_total: number | string | null;
  accepted_total: number | string | null;
  expected_date: string | null;
  first_expected_date: string | null;
  accepted_at: string | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  confirmed_at: string | null;
  problem_status: OrderView["problem_status"];
  problem_reply: string | null;
  payable_total: number | string | null;
  disputed_total: number | string;
};

const numberOr = (value: number | string | null): number | null => (value === null ? null : Number(value));

/** The value of a placed order as saved: what was accepted, once it was. */
export const placedTotal = (row: Pick<OrderStepRow, "estimated_total" | "accepted_total">): number | null =>
  numberOr(row.accepted_total ?? row.estimated_total);

export type OrderSteps = Pick<
  OrderView,
  | "expected_date"
  | "first_expected_date"
  | "accepted_at"
  | "dispatched_at"
  | "delivered_at"
  | "confirmed_at"
  | "problem_status"
  | "problem_reply"
  | "payable_total"
  | "disputed_total"
>;

export const orderSteps = (row: OrderStepRow): OrderSteps => ({
  expected_date: row.expected_date,
  first_expected_date: row.first_expected_date,
  accepted_at: row.accepted_at,
  dispatched_at: row.dispatched_at,
  delivered_at: row.delivered_at,
  confirmed_at: row.confirmed_at,
  problem_status: row.problem_status,
  problem_reply: row.problem_reply,
  payable_total: numberOr(row.payable_total),
  disputed_total: Number(row.disputed_total),
});

type Stepped = { status: OrderStatus } & Pick<OrderSteps, "expected_date" | "delivered_at" | "confirmed_at">;

/** Accepted, not yet delivered, and its day has passed. An order with no date is never late. */
export const isLate = (order: Stepped, today: string): boolean =>
  (order.status === "accepted" || order.status === "dispatched") &&
  order.expected_date !== null &&
  order.expected_date < today;

/** Delivered, and the shop has not said yet what it received. Orders from before the check existed need none. */
export const needsCheck = (order: Stepped): boolean =>
  order.status === "delivered" && order.delivered_at !== null && order.confirmed_at === null;
