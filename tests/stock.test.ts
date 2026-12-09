import { describe, expect, it } from "vitest";
import { availability, billTotal, dayReport, inStockUnit, stockUnitOf, type Sale } from "@/lib/stock/compute";

describe("stock", () => {
  it("turns a delivery's cartons and boxes into what the shop counts", () => {
    const item = { unit: "piece" as const, case_size: 48, box_size: 12 };
    expect(inStockUnit(2, "carton", item)).toBe(96);
    expect(inStockUnit(2, "box", item)).toBe(24);
    expect(inStockUnit(2, "box", { ...item, box_size: null })).toBeNull();
  });

  it("counts cartons and dozens in pieces", () => {
    expect(stockUnitOf({ unit: "dozen", case_size: null })).toEqual({ unit: "piece", per: 12 });
    expect(stockUnitOf({ unit: "kg", case_size: null })).toEqual({ unit: "kg", per: 1 });
  });
});

describe("a customer's bill", () => {
  it("gives what there is, and never charges for what is finished", () => {
    expect(availability(2, 10)).toEqual({ state: "available", quantity: 2 });
    expect(availability(5, 3)).toEqual({ state: "less", quantity: 3 });
    expect(availability(1, 0)).toEqual({ state: "finished", quantity: 0 });
  });

  it("is ₹118 for 2 kg of sugar and a salt when the butter is finished", () => {
    expect(
      billTotal([
        { quantity: 2, selling_price: 45 },
        { quantity: 1, selling_price: 28 },
        { quantity: 0, selling_price: 60 },
      ]),
    ).toBe(118);
  });
});

describe("dayReport", () => {
  const sale = (method: Sale["method"], selling_price: number, unit_cost: number | null): Sale => ({
    method,
    quantity: 1,
    selling_price,
    unit_cost,
  });

  it("is the example of the plan", () => {
    const report = dayReport(
      [sale("cash", 7000, 5700), sale("online", 3000, 2500)],
      [{ label: "Bread", quantity: 4, unit_cost: 50, reason: "expired" }],
    );
    expect(report).toEqual({
      sales: { total: 10000, cash: 7000, online: 3000 },
      cost: { total: 8200, cash: 5700, online: 2500 },
      profit: { total: 1800, cash: 1300, online: 500 },
      loss: 200,
      day_profit: 1600,
      cost_unknown: 0,
    });
  });

  it("says when a cost is not known", () => {
    expect(dayReport([sale("cash", 50, null)], []).cost_unknown).toBe(1);
  });
});
