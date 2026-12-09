import { describe, expect, it } from "vitest";
import { balanceOf, orderPayment, type PaymentEntry } from "@/lib/payments/ledger";

const entry = (id: string, overrides: Partial<PaymentEntry> = {}): PaymentEntry => ({
  id,
  distributor_id: "sharma",
  shop_id: "shop",
  order_id: null,
  kind: "payment",
  amount: 100,
  method: "cash",
  paid_on: "2026-12-09",
  recorded_by: "shop",
  status: "confirmed",
  corrects: null,
  note: null,
  created_at: "2026-12-09T10:00:00Z",
  ...overrides,
});
const order = { id: "o1", payable_total: 1000, disputed_total: 40 };

describe("orderPayment", () => {
  it("goes from unpaid to part paid to paid", () => {
    expect(orderPayment(order, [])).toMatchObject({ state: "unpaid", left: 1000 });
    expect(orderPayment(order, [entry("a", { order_id: "o1", amount: 400 })])).toMatchObject({ state: "part", left: 600 });
    expect(orderPayment(order, [entry("a", { order_id: "o1", amount: 1000 })])).toMatchObject({ state: "paid", left: 0 });
  });

  it("owes nothing before the delivery is confirmed", () => {
    expect(orderPayment({ ...order, payable_total: null }, [])).toMatchObject({ state: "unpaid", payable: 0, left: 0 });
  });
});

describe("balanceOf", () => {
  it("counts a payment only once the other side confirms it", () => {
    const waiting = entry("a", { amount: 400, status: "waiting" });
    expect(balanceOf([order], [waiting])).toMatchObject({ balance: 1000, waiting: 400, disputed: 40 });
    expect(balanceOf([order], [{ ...waiting, status: "confirmed" }])).toMatchObject({ balance: 600, waiting: 0 });
    expect(balanceOf([order], [{ ...waiting, status: "rejected" }])).toMatchObject({ balance: 1000, waiting: 0 });
  });

  it("adds the old balance, and goes below zero on an advance", () => {
    expect(balanceOf([], [entry("o", { kind: "opening", amount: 500 })]).balance).toBe(500);
    expect(balanceOf([], [entry("a", { amount: 300 })]).balance).toBe(-300);
  });

  it("puts a wrong payment right with a correction, and keeps both", () => {
    const wrong = entry("a", { order_id: "o1", amount: 500 });
    const fix = entry("b", { kind: "correction", corrects: "a", amount: -100 });
    expect(balanceOf([order], [wrong, fix])).toMatchObject({ paid: 400, balance: 600 });
    expect(orderPayment(order, [wrong, fix]).paid).toBe(400);
  });
});
