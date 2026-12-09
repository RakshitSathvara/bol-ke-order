import { describe, expect, it } from "vitest";
import { priceOf, unitsPerOrderUnit } from "@/lib/orders/compute";
import { acceptance, deliveryCheck } from "@/lib/orders/delivery";
import { isLate, needsCheck } from "@/lib/orders/steps";

const line = (line_index: number, quantity: number, unit_price: number | null = 10, units_per: number | null = 1) => ({
  line_index,
  quantity,
  unit_price,
  units_per,
});

describe("a saved price", () => {
  it("is worked out from the saved rate and pack size", () => {
    expect(priceOf(2, 72, 10)).toBe(1440);
  });

  it("is not known when the box or carton size is not", () => {
    expect(unitsPerOrderUnit("box", { unit: "piece", case_size: 48, box_size: null })).toBeNull();
    expect(unitsPerOrderUnit("carton", { unit: "piece", case_size: null })).toBeNull();
    expect(priceOf(2, null, 10)).toBeNull();
  });

  it("counts a box by its own size, not the carton's", () => {
    expect(unitsPerOrderUnit("box", { unit: "piece", case_size: 48, box_size: 12 })).toBe(12);
  });
});

describe("acceptance", () => {
  const lines = [line(0, 30), line(1, 5, 100)];

  it("accepts in full what the agency says nothing about", () => {
    expect(acceptance(lines, undefined)).toEqual({
      ok: true,
      lines: [
        { line_index: 0, accepted_quantity: 30 },
        { line_index: 1, accepted_quantity: 5 },
      ],
      total: 800,
    });
  });

  it("makes the total from the accepted quantities", () => {
    const result = acceptance(lines, [
      { line_index: 0, accepted_quantity: 20 },
      { line_index: 1, accepted_quantity: 0 },
    ]);
    expect(result).toMatchObject({ ok: true, total: 200 });
  });

  it("refuses more than was ordered, and a line that is not there", () => {
    expect(acceptance(lines, [{ line_index: 0, accepted_quantity: 31 }])).toEqual({ ok: false, reason: "lines" });
    expect(acceptance(lines, [{ line_index: 0, accepted_quantity: -1 }])).toEqual({ ok: false, reason: "lines" });
    expect(acceptance(lines, [{ line_index: 9, accepted_quantity: 1 }])).toEqual({ ok: false, reason: "lines" });
  });

  it("is a decline when nothing can be supplied", () => {
    const none = lines.map(({ line_index }) => ({ line_index, accepted_quantity: 0 }));
    expect(acceptance(lines, none)).toEqual({ ok: false, reason: "none" });
  });
});

describe("deliveryCheck", () => {
  const lines = [{ ...line(0, 30), accepted_quantity: 30 }];

  it("takes everything as received in one tap", () => {
    expect(deliveryCheck(lines, undefined)).toMatchObject({ ok: true, payable: 300, disputed: 0, problem: false });
  });

  it("owes for the 28 good ones of 30 and disputes the rest", () => {
    expect(deliveryCheck(lines, [{ line_index: 0, received_quantity: 28, received_reason: "damaged" }])).toMatchObject({
      ok: true,
      payable: 280,
      disputed: 20,
      problem: true,
    });
  });

  it("needs a reason, and no more than was accepted", () => {
    expect(deliveryCheck(lines, [{ line_index: 0, received_quantity: 28 }])).toEqual({ ok: false });
    expect(deliveryCheck(lines, [{ line_index: 0, received_quantity: 31, received_reason: "short" }])).toEqual({ ok: false });
  });
});

describe("where an order is", () => {
  const order = { status: "accepted" as const, expected_date: "2026-12-10", delivered_at: null, confirmed_at: null };

  it("is late once its day has passed, and never without a day", () => {
    expect(isLate(order, "2026-12-10")).toBe(false);
    expect(isLate(order, "2026-12-11")).toBe(true);
    expect(isLate({ ...order, expected_date: null }, "2026-12-11")).toBe(false);
    expect(isLate({ ...order, status: "delivered" }, "2026-12-11")).toBe(false);
  });

  it("waits for the shop's check after delivery", () => {
    const delivered = { ...order, status: "delivered" as const, delivered_at: "2026-12-10T05:00:00Z" };
    expect(needsCheck(delivered)).toBe(true);
    expect(needsCheck({ ...delivered, confirmed_at: "2026-12-10T06:00:00Z" })).toBe(false);
    expect(needsCheck({ ...delivered, delivered_at: null })).toBe(false); // from before the check existed
  });
});
