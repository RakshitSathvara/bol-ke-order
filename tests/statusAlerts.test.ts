import { describe, expect, it } from "vitest";
import type { OrderStatus } from "@/domain/schema";
import { statusChanges, statusSpeech, untold, type StatusChange } from "@/lib/orders/statusAlerts";

const order = (id: string, status: OrderStatus, distributor_name = "Gupta Agency", distributor_note: string | null = null) => ({
  id,
  status,
  distributor_name,
  distributor_note,
});

describe("statusChanges", () => {
  const before = new Map<string, OrderStatus>([
    ["a", "sent"],
    ["b", "accepted"],
    ["c", "dispatched"],
    ["d", "sent"],
    ["e", "sent"],
  ]);

  it("tells what a distributor did since the last look", () => {
    expect(
      statusChanges(before, [
        order("a", "accepted", "Gupta Agency", "Kal subah 10 baje"),
        order("b", "dispatched", "Sharma Traders"),
        order("c", "delivered"),
        order("d", "declined", "Sharma Traders", "Maggi khatam hai"),
      ]),
    ).toEqual([
      { id: "a", distributor: "Gupta Agency", status: "accepted", note: "Kal subah 10 baje" },
      { id: "b", distributor: "Sharma Traders", status: "dispatched", note: null },
      { id: "c", distributor: "Gupta Agency", status: "delivered", note: null },
      { id: "d", distributor: "Sharma Traders", status: "declined", note: "Maggi khatam hai" },
    ]);
  });

  it("is silent about the shop's own steps, orders it has not seen, and orders that did not move", () => {
    expect(
      statusChanges(before, [
        order("a", "sent"), // not moved
        order("e", "cancelled"), // the shop took it back
        order("new", "accepted"), // first seen now
      ]),
    ).toEqual([]);
  });

  it("drops an empty note and cuts a long one", () => {
    const [blank] = statusChanges(before, [order("a", "accepted", "Gupta Agency", "   ")]);
    expect(blank.note).toBeNull();
    const [long] = statusChanges(before, [order("a", "accepted", "Gupta Agency", "x".repeat(400))]);
    expect(long.note).toHaveLength(150);
  });

  it("does not repeat the message from accepting once the order moves on", () => {
    const later = statusChanges(before, [
      order("b", "dispatched", "Gupta Agency", "Kal subah 10 baje"),
      order("c", "delivered", "Gupta Agency", "Kal subah 10 baje"),
    ]);
    expect(later.map((change) => change.note)).toEqual([null, null]);
  });
});

describe("untold", () => {
  const changes: StatusChange[] = [
    { id: "a", distributor: "Gupta Agency", status: "accepted", note: null },
    { id: "b", distributor: "Sharma Traders", status: "dispatched", note: null },
  ];

  it("leaves out what another tab has already told", () => {
    const told = new Map<string, OrderStatus>([
      ["a", "accepted"],
      ["b", "accepted"],
    ]);
    expect(untold(changes, told)).toEqual([changes[1]]);
  });

  it("tells everything when nothing is kept on the device", () => {
    expect(untold(changes, null)).toEqual(changes);
  });
});

describe("statusSpeech", () => {
  it("says each step in Hindi, with the distributor's message", () => {
    expect(statusSpeech({ id: "a", distributor: "Gupta Agency", status: "accepted", note: "Kal subah 10 baje" })).toBe(
      "Gupta Agency ने आपका order मंज़ूर किया। संदेश: Kal subah 10 baje",
    );
    expect(statusSpeech({ id: "b", distributor: "Sharma Traders", status: "dispatched", note: null })).toBe(
      "Sharma Traders ने आपका माल भेज दिया है।",
    );
    expect(statusSpeech({ id: "c", distributor: "Gupta Agency", status: "delivered", note: null })).toBe(
      "Gupta Agency का order पहुँच गया। माल देख कर बताइये।",
    );
    expect(statusSpeech({ id: "d", distributor: "Sharma Traders", status: "declined", note: null })).toBe(
      "Sharma Traders ने आपका order मना कर दिया।",
    );
  });
});
