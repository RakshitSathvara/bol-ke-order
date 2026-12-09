import type { OrderStatus, Unit } from "@/domain/schema";
import { seasonFactor, type SeasonGroup } from "@/domain/season";
import { monthOf } from "@/lib/dates";
import { isLate } from "@/lib/orders/steps";

/**
 * The Notifier's reminders, worked out from how things are now. Pure, so it is
 * unit-tested. A reminder's key names what it is about: the same thing is told
 * once, and told again only when it has changed, such as a new delivery day.
 */

export const REMINDER_TYPES = ["late", "delivery", "back", "low", "month", "season"] as const;
export type ReminderType = (typeof REMINDER_TYPES)[number];

export type Reminder = {
  type: ReminderType;
  /** What is marked as told; a reminder about several things has several. */
  keys: string[];
  /** A sentence looked up in the screen's language, with what fills it. */
  text: string;
  values: Record<string, string | number>;
  /** The screen it is about. */
  href: string;
};

export type ReminderFacts = {
  today: string;
  orders: {
    id: string;
    status: OrderStatus;
    distributor_name: string | null;
    expected_date: string | null;
    delivered_at: string | null;
    confirmed_at: string | null;
  }[];
  drafts: { id: string; month: string; status: string }[];
  pending: {
    id: string;
    name: string;
    unit: Unit;
    offers: { distributor_name: string; catalogue_item_id: string; rate: number | null }[];
  }[];
  low: { id: string; label: string; low_since: string | null }[];
  /** The season goods this shop has bought before. */
  seasonGroups: SeasonGroup[];
};

const names = (all: string[]) =>
  all.length > 4 ? `${all.slice(0, 4).join(", ")} +${all.length - 4}` : all.join(", ");

/** The month's drafts are announced by the month, looked up in the screen's language: "{month}" is yyyy-mm-dd. */
export function remindersFor(facts: ReminderFacts, off: readonly string[] = [], told: ReadonlySet<string> = new Set()): Reminder[] {
  const all: Reminder[] = [];
  const add = (reminder: Reminder) => {
    if (!off.includes(reminder.type) && reminder.keys.some((key) => !told.has(key))) all.push(reminder);
  };

  for (const order of facts.orders) {
    const agency = order.distributor_name ?? "";
    if (isLate(order, facts.today)) {
      add({
        type: "late",
        keys: [`late:${order.id}:${order.expected_date}`],
        text: "Your {agency} order is late. It was expected on {day}.",
        values: { agency, day: order.expected_date! },
        href: `/store/orders?order=${order.id}`,
      });
    } else if ((order.status === "accepted" || order.status === "dispatched") && order.expected_date === facts.today) {
      add({
        type: "delivery",
        keys: [`delivery:${order.id}:${order.expected_date}`],
        text: "Your {agency} order is expected today.",
        values: { agency },
        href: `/store/orders?order=${order.id}`,
      });
    }
  }

  for (const item of facts.pending) {
    if (item.offers.length === 0) continue;
    const first = item.offers.length === 1 ? item.offers[0] : null;
    const offers = item.offers.map((offer) => 
      offer.rate === null ? offer.distributor_name : `${offer.distributor_name} ₹${offer.rate.toLocaleString("en-IN")} (1 ${item.unit})`,
    );
    add({
      type: "back",
      // Told once for the item, however many agencies get it back.
      keys: [`back:${item.id}`],
      text: first && first.rate === null ? "{item} is back in stock at {offers}. No rate given." : "{item} is back in stock: {offers}.",
      values: { item: item.name, offers: offers.join(", ") },
      href: "/store/pending",
    });
  }

  // Low items are told together: one sentence, not twenty.
  const keyOf = (item: ReminderFacts["low"][number]) => `low:${item.id}:${item.low_since ?? ""}`;
  const low = facts.low.filter((item) => !told.has(keyOf(item)));
  if (low.length > 0) {
    add({
      type: "low",
      keys: low.map(keyOf),
      text: "Running low in the shop: {items}.",
      values: { items: names(low.map((item) => item.label)) },
      href: "/store/stock",
    });
  }

  const ready = facts.drafts.filter((draft) => draft.status === "ready");
  if (ready.length > 0) {
    add({
      type: "month",
      keys: [`month:${ready[0].month}`],
      text: "Your {month} draft is ready.",
      values: { month: ready[0].month },
      href: "/store/monthly",
    });
  }

  for (const group of facts.seasonGroups) {
    const now = seasonFactor(group, facts.today);
    const before = seasonFactor(group, monthOf(facts.today, -1));
    const next = seasonFactor(group, monthOf(facts.today, 1));
    const item = group === "ice_cream" ? "Ice cream" : "Cold drinks";
    const month = monthOf(facts.today);
    if (next >= 1.4 && now < next) {
      add({
        type: "season",
        keys: [`season:${group}:up:${month}`],
        text: group === "ice_cream" ? "Summer is coming: ice cream will sell more." : "Summer is coming: cold drinks will sell more.",
        values: { item },
        href: "/store/monthly",
      });
    } else if (before >= 1.4 && now < 1.4) {
      add({
        type: "season",
        keys: [`season:${group}:down:${month}`],
        text: group === "ice_cream" ? "Summer is over: order less ice cream." : "Summer is over: order fewer cold drinks.",
        values: { item },
        href: "/store/monthly",
      });
    }
  }

  return all.sort((a, b) => REMINDER_TYPES.indexOf(a.type) - REMINDER_TYPES.indexOf(b.type));
}
