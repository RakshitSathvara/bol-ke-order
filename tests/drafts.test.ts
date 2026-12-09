import { describe, expect, it } from "vitest";
import { planMonth, weightedAverage, type HistoryLine, type PlanInput } from "@/lib/drafts/compute";

let orders = 0;
const bought = (day: string, quantity: number, overrides: Partial<HistoryLine> = {}): HistoryLine => ({
  order_id: `o${(orders += 1)}`,
  day,
  distributor_id: "sharma",
  catalogue_item_id: "sharma-salt",
  key: "salt",
  unit: "packet",
  quantity,
  units_per: 1,
  ...overrides,
});
const plan = (history: HistoryLine[], overrides: Partial<PlanInput> = {}) =>
  planMonth({ month: "2027-01-01", history, labelOf: () => "Tata Salt 1 kg", ...overrides });
const only = (history: HistoryLine[], overrides: Partial<PlanInput> = {}) => plan(history, overrides).get("sharma")!.lines[0];
const why = (line: { reasons: { text: string }[] }) => line.reasons.map((reason) => reason.text).join(" | ");

describe("weightedAverage", () => {
  it("counts recent months more", () => {
    expect(weightedAverage([36, 30])).toBeCloseTo(33.6);
    expect(weightedAverage([30, 20, 10])).toBeCloseTo(23.33, 1);
    expect(weightedAverage([])).toBe(0);
  });
});

describe("planMonth", () => {
  it("suggests 34 after 36 in December and 30 in November", () => {
    const line = only([bought("2026-12-05", 36), bought("2026-11-05", 30)]);
    expect(line).toMatchObject({ last_quantity: 36, suggested: 34, selected: true });
    expect(why(line)).toContain("recent months count more");
  });

  it("starts from last month when that is all there is", () => {
    const line = only([bought("2026-12-05", 12)]);
    expect(line.suggested).toBe(12);
    expect(why(line)).toBe("Same as last month");
  });

  it("takes off what is in the shop and on the way", () => {
    const line = only([bought("2026-12-05", 30)], { inShop: () => 8, onTheWay: () => 10 });
    expect(line.suggested).toBe(12);
    expect(why(line)).toContain("{expected} needed, {shop} in the shop, {coming} on the way");
  });

  it("leaves out an item there is enough of", () => {
    expect(only([bought("2026-12-05", 30)], { inShop: () => 40 })).toMatchObject({ suggested: 0, selected: false });
  });

  it("goes by what customers bought when the shop has sales", () => {
    const line = only([bought("2026-12-05", 30)], { soldIn: () => 20 });
    expect(line.suggested).toBe(20);
    expect(why(line)).toContain("From what customers bought");
  });

  it("lists, but does not select, what was bought in only one of three months", () => {
    const history = [bought("2026-10-05", 5), bought("2026-12-05", 9, { key: "party", catalogue_item_id: "sharma-party" })];
    const lines = plan(history).get("sharma")!.lines;
    expect(lines.every((line) => !line.selected)).toBe(true);
  });

  it("splits fresh items into the shop's usual orders", () => {
    const milk = ["01", "08", "15", "22"].map((day) => bought(`2026-12-${day}`, 10, { key: "milk" }));
    const line = only(milk, { labelOf: () => "Amul Milk 500 ml", inShop: () => 10 });
    expect(line).toMatchObject({ suggested: 40, per_order: 10 });
  });

  it("makes one plan for each agency, from whom the item is usually bought", () => {
    const plans = plan([bought("2026-12-05", 5), bought("2026-12-06", 3, { key: "oil", distributor_id: "gupta", catalogue_item_id: "gupta-oil" })]);
    expect([...plans.keys()].sort()).toEqual(["gupta", "sharma"]);
  });

  it("expects more cold drinks as summer comes", () => {
    const history = [bought("2027-03-05", 20), bought("2027-02-05", 20)];
    const line = only(history, { month: "2027-04-01", labelOf: () => "Thums Up 750 ml" });
    expect(line.suggested).toBeGreaterThan(20);
    expect(why(line)).toContain("season is coming");
  });

  it("makes nothing without past orders", () => {
    expect(plan([]).size).toBe(0);
  });
});
