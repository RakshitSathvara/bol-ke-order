import type { InboxStatus } from "./types";

/** What a distributor can do to an order, and when. Pure, so it is unit-tested. */

export type OrderAction = "accept" | "decline" | "dispatch" | "deliver";

const TRANSITIONS: Record<OrderAction, { from: InboxStatus; to: InboxStatus }> = {
  accept: { from: "sent", to: "accepted" },
  decline: { from: "sent", to: "declined" },
  dispatch: { from: "accepted", to: "dispatched" },
  deliver: { from: "dispatched", to: "delivered" },
};

export function isOrderAction(value: unknown): value is OrderAction {
  // hasOwn, not `in`: "toString" is not an action.
  return typeof value === "string" && Object.hasOwn(TRANSITIONS, value);
}

/** The status an action leads to, and the only status it may start from. */
export function transitionFor(action: OrderAction): { from: InboxStatus; to: InboxStatus } {
  return TRANSITIONS[action];
}

/** The actions open to the distributor for an order in this status. */
export function actionsFor(status: InboxStatus): OrderAction[] {
  return (Object.keys(TRANSITIONS) as OrderAction[]).filter(
    (action) => TRANSITIONS[action].from === status,
  );
}
