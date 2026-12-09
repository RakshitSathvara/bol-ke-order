import type { OrderStatus } from "@/domain/schema";

/**
 * Telling the shop what its distributors did with its orders. The shop's own
 * steps, sending and taking an order back, are not news to the shop; a
 * distributor accepting, dispatching, delivering or declining is.
 */

export type DistributorStep = "partly" | "new_date" | "agreed" | "replied" | "accepted" | "dispatched" | "delivered" | "declined";

export type StatusChange = {
  id: string;
  distributor: string;
  status: DistributorStep;
  /** What the distributor wrote, such as "Kal subah 10 baje". */
  note: string | null;
  /** The day it is expected, yyyy-mm-dd, when that is the news. */
  day?: string;
  /** What the watch remembers once this is told, when it is more than the status. */
  state?: string;
};

const DISTRIBUTOR_STEPS: ReadonlySet<OrderStatus> = new Set(["accepted", "dispatched", "delivered", "declined"]);

/**
 * The distributor writes to the shop when accepting or declining. The order
 * keeps that message afterwards, so it is told only with those two steps.
 */
const NOTE_STEPS: ReadonlySet<OrderStatus> = new Set(["accepted", "declined"]);

/** A note is said aloud, so a long one is cut short. */
const MAX_NOTE = 150;

type Watched = {
  id: string;
  status: OrderStatus;
  distributor_name: string | null;
  distributor_note: string | null;
  partly?: boolean;
  expected_date?: string | null;
  problem_status?: "open" | "agreed" | null;
  problem_reply?: string | null;
};

/**
 * What is remembered of an order between two looks: its status, and once there
 * are any, its delivery day, the shop's report and the reply to it.
 */
export function stateOf(order: Omit<Watched, "distributor_name" | "distributor_note">): string {
  const more = [order.expected_date ?? "", order.problem_status ?? "", order.problem_reply ?? ""];
  return more.every((one) => one === "") ? order.status : [order.status, ...more].join("|");
}

/**
 * The orders a distributor has moved on since the last look. An order seen
 * for the first time is not news: it was sent from this shop a moment ago.
 */
export function statusChanges(before: ReadonlyMap<string, string>, now: Watched[]): StatusChange[] {
  return now.flatMap((order): StatusChange[] => {
    const was = before.get(order.id);
    const state = stateOf(order);
    if (was === undefined || was === state) return [];
    const [status, day, problem, ...reply] = was.split("|");
    const change = (step: DistributorStep, note: string | null): StatusChange => ({
      id: order.id,
      distributor: order.distributor_name ?? "Distributor",
      status: step,
      note: note?.trim().slice(0, MAX_NOTE) || null,
      ...(state === order.status ? {} : { state }),
      ...(order.expected_date && (step === "accepted" || step === "partly" || step === "dispatched" || step === "new_date")
        ? { day: order.expected_date }
        : {}),
    });
    if (status !== order.status) {
      if (!DISTRIBUTOR_STEPS.has(order.status)) return [];
      const step = order.status === "accepted" && order.partly ? "partly" : (order.status as DistributorStep);
      return [change(step, NOTE_STEPS.has(order.status) ? order.distributor_note : null)];
    }
    if (day && order.expected_date && day !== order.expected_date) return [change("new_date", null)];
    if (problem === "open" && order.problem_status === "agreed") return [change("agreed", null)];
    if (problem === "open" && order.problem_reply && reply.join("|") !== order.problem_reply) {
      return [change("replied", order.problem_reply)];
    }
    return [];
  });
}

/**
 * Leaves out what another tab of the app on this device has already told.
 * Every tab keeps the same record of statuses on the device, so a change
 * told in one tab is not told again when the shop opens another.
 */
export function untold(changes: StatusChange[], told: ReadonlyMap<string, string> | null): StatusChange[] {
  return told ? changes.filter((change) => told.get(change.id) !== (change.state ?? change.status)) : changes;
}

/** "Gupta Agency ने आपका order मंज़ूर किया। 11 दिसंबर को आएगा।" */
export function statusSpeech(change: StatusChange): string {
  const said = {
    accepted: `${change.distributor} ने आपका order मंज़ूर किया।`,
    partly: `${change.distributor} ने आपका order मंज़ूर किया, पर कुछ items कम हैं।`,
    dispatched: `${change.distributor} ने आपका माल भेज दिया है।`,
    delivered: `${change.distributor} का order पहुँच गया। माल देख कर बताइये।`,
    declined: `${change.distributor} ने आपका order मना कर दिया।`,
    new_date: `${change.distributor} ने delivery का दिन बदल दिया।`,
    agreed: `${change.distributor} ने आपकी बताई दिक्कत मान ली।`,
    replied: `${change.distributor} ने आपकी बताई दिक्कत पर जवाब दिया।`,
  }[change.status];
  const day = change.day
    ? ` ${new Intl.DateTimeFormat("hi-IN-u-nu-latn", { day: "numeric", month: "long" }).format(new Date(`${change.day}T00:00:00`))} को आएगा।`
    : "";
  return `${said}${day}${change.note ? ` संदेश: ${change.note}` : ""}`;
}
