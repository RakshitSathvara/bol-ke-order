import type { OrderStatus } from "@/domain/schema";

/**
 * Telling the shop what its distributors did with its orders. The shop's own
 * steps, sending and taking an order back, are not news to the shop; a
 * distributor accepting, dispatching, delivering or declining is.
 */

export type DistributorStep = "accepted" | "dispatched" | "delivered" | "declined";

export type StatusChange = {
  id: string;
  distributor: string;
  status: DistributorStep;
  /** What the distributor wrote, such as "Kal subah 10 baje". */
  note: string | null;
};

const DISTRIBUTOR_STEPS: ReadonlySet<OrderStatus> = new Set(["accepted", "dispatched", "delivered", "declined"]);

/**
 * The distributor writes to the shop when accepting or declining. The order
 * keeps that message afterwards, so it is told only with those two steps.
 */
const NOTE_STEPS: ReadonlySet<OrderStatus> = new Set(["accepted", "declined"]);

/** A note is said aloud, so a long one is cut short. */
const MAX_NOTE = 150;

/**
 * The orders a distributor has moved on since the last look. An order seen
 * for the first time is not news: it was sent from this shop a moment ago.
 */
export function statusChanges(
  before: ReadonlyMap<string, OrderStatus>,
  now: { id: string; status: OrderStatus; distributor_name: string | null; distributor_note: string | null }[],
): StatusChange[] {
  return now
    .filter((order) => {
      const was = before.get(order.id);
      return was !== undefined && was !== order.status && DISTRIBUTOR_STEPS.has(order.status);
    })
    .map((order) => ({
      id: order.id,
      distributor: order.distributor_name ?? "Distributor",
      status: order.status as DistributorStep,
      note: NOTE_STEPS.has(order.status) ? order.distributor_note?.trim().slice(0, MAX_NOTE) || null : null,
    }));
}

/**
 * Leaves out what another tab of the app on this device has already told.
 * Every tab keeps the same record of statuses on the device, so a change
 * told in one tab is not told again when the shop opens another.
 */
export function untold(changes: StatusChange[], told: ReadonlyMap<string, OrderStatus> | null): StatusChange[] {
  return told ? changes.filter((change) => told.get(change.id) !== change.status) : changes;
}

/** What the app says: "Gupta Agency ने आपका order मंज़ूर किया। संदेश: कल सुबह 10 बजे।" */
export function statusSpeech(change: StatusChange): string {
  const said = {
    accepted: `${change.distributor} ने आपका order मंज़ूर किया।`,
    dispatched: `${change.distributor} ने आपका माल भेज दिया है।`,
    delivered: `${change.distributor} का order पहुँच गया।`,
    declined: `${change.distributor} ने आपका order मना कर दिया।`,
  }[change.status];
  return change.note ? `${said} संदेश: ${change.note}` : said;
}
