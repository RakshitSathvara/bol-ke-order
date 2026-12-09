import { describe, expect, it } from "vitest";
import { remindersFor, type ReminderFacts } from "@/lib/reminders/compute";

const order = {
  id: "o1",
  status: "accepted" as const,
  distributor_name: "Gupta Agency",
  expected_date: "2026-12-09",
  delivered_at: null,
  confirmed_at: null,
};
const facts: ReminderFacts = {
  today: "2026-12-09",
  orders: [order, { ...order, id: "o2", distributor_name: "Sharma Traders", expected_date: "2026-12-07" }],
  drafts: [{ id: "d1", month: "2026-12-01", status: "ready" }],
  pending: [
    { id: "p1", name: "Maggi 70 g", unit: "packet", offers: [{ distributor_name: "Gupta Agency", catalogue_item_id: "c1", rate: 14 }] },
    { id: "p2", name: "Urad Dal", unit: "kg", offers: [] },
  ],
  low: [{ id: "s1", label: "Tata Salt 1 kg", low_since: "2026-12-08T10:00:00Z" }],
  seasonGroups: [],
};

describe("remindersFor", () => {
  it("puts the most urgent first", () => {
    expect(remindersFor(facts).map((one) => one.type)).toEqual(["late", "delivery", "back", "low", "month"]);
  });

  it("names the agency and its rate when a pending item is back", () => {
    expect(remindersFor(facts)[2].values.offers).toBe("Gupta Agency ₹14 (1 packet)");
  });

  it("says nothing about a pending item no agency has", () => {
    expect(JSON.stringify(remindersFor(facts))).not.toContain("Urad Dal");
  });

  it("tells each once, and again only when the delivery day moves", () => {
    const told = new Set(remindersFor(facts).flatMap((one) => one.keys));
    expect(remindersFor(facts, [], told)).toEqual([]);
    const moved = { ...facts, today: "2026-12-11", orders: [{ ...order, expected_date: "2026-12-11" }] };
    expect(remindersFor(moved, [], told).map((one) => one.type)).toEqual(["delivery"]);
  });

  it("leaves out a type the shop turned off", () => {
    expect(remindersFor(facts, ["low", "month"]).map((one) => one.type)).toEqual(["late", "delivery", "back"]);
  });
});
