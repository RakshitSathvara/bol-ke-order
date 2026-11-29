import { describe, expect, it } from "vitest";
import type { OrderLine, ParsedOrder } from "@/domain/schema";
import {
  distributorQuestion,
  routeLine,
  routeParsed,
  type Offer,
  type RouteContext,
} from "@/lib/orders/route";

const SHARMA = { id: "sharma", name: "Sharma Traders" };
const GUPTA = { id: "gupta", name: "Gupta Agency" };
const BOTH = [SHARMA.id, GUPTA.id];

/** A distributor's row for Maggi, unless another row is named. */
const offer = (distributor_id: string, catalogue_item_id = `${distributor_id}-maggi`): Offer => ({
  distributor_id,
  catalogue_item_id,
});

describe("routeLine", () => {
  const route = (input: Partial<Parameters<typeof routeLine>[0]>) =>
    routeLine({ offers: [], shopDistributors: BOTH, lastSupplier: null, current: null, ...input });

  it("sends a product only one distributor stocks to that one", () => {
    expect(route({ offers: [offer("gupta")] })).toEqual({
      kind: "assigned",
      distributor_id: "gupta",
      catalogue_item_id: "gupta-maggi",
    });
  });

  it("sends a product both stock to whoever supplied it last, with that one's row", () => {
    expect(route({ offers: [offer("sharma"), offer("gupta")], lastSupplier: "gupta" })).toEqual({
      kind: "assigned",
      distributor_id: "gupta",
      catalogue_item_id: "gupta-maggi",
    });
  });

  it("asks about a product both stock that was never ordered", () => {
    expect(route({ offers: [offer("sharma"), offer("gupta")] })).toEqual({
      kind: "ask",
      distributor_ids: ["sharma", "gupta"],
    });
  });

  it("keeps the distributor a corrected line already has", () => {
    expect(
      route({ offers: [offer("sharma"), offer("gupta")], lastSupplier: "gupta", current: "sharma" }),
    ).toEqual({ kind: "assigned", distributor_id: "sharma", catalogue_item_id: "sharma-maggi" });
  });

  it("passes over a last supplier that no longer stocks it", () => {
    expect(route({ offers: [offer("sharma")], lastSupplier: "gupta" })).toEqual({
      kind: "assigned",
      distributor_id: "sharma",
      catalogue_item_id: "sharma-maggi",
    });
  });

  it("ignores the rows of a distributor the shop does not buy from", () => {
    expect(route({ offers: [offer("sharma"), offer("other")], lastSupplier: "other" })).toEqual({
      kind: "assigned",
      distributor_id: "sharma",
      catalogue_item_id: "sharma-maggi",
    });
  });

  it("asks where to get an item no catalogue has, unless the answer is plain", () => {
    expect(route({})).toEqual({ kind: "ask", distributor_ids: BOTH });
    expect(route({ shopDistributors: ["sharma"] })).toEqual({
      kind: "assigned",
      distributor_id: "sharma",
      catalogue_item_id: null,
    });
    expect(route({ current: "gupta" })).toEqual({
      kind: "assigned",
      distributor_id: "gupta",
      catalogue_item_id: null,
    });
  });
});

describe("distributorQuestion", () => {
  it("names the choices, which are also the tap answers", () => {
    expect(distributorQuestion("Maggi", [SHARMA, GUPTA], true)).toEqual({
      question_hi: "Maggi किससे मंगाएं: Sharma Traders या Gupta Agency?",
      options: ["Sharma Traders", "Gupta Agency"],
      kind: "distributor",
    });
  });

  it("offers to take off an item no catalogue has, or to ask a distributor for it", () => {
    expect(distributorQuestion("Urad Dal", [SHARMA, GUPTA], false)).toEqual({
      question_hi: "Urad Dal अभी किसी catalogue में नहीं है। हटा दें, या Sharma Traders या Gupta Agency से मंगाएं?",
      options: ["हटा दो", "Sharma Traders", "Gupta Agency"],
      kind: "distributor",
    });
  });
});

describe("routeParsed", () => {
  const line = (overrides: Partial<OrderLine> = {}): OrderLine => ({
    raw_phrase: "Maggi 2 carton",
    brand: "Maggi",
    item: "Maggi Noodles",
    variant: null,
    pack_size: "70 g",
    quantity: 2,
    unit: "carton",
    needs_quantity: false,
    catalogue_item_id: "sharma-maggi",
    confidence: 0.95,
    replaces_line_index: null,
    ...overrides,
  });
  const OFFERS: Record<string, Offer[]> = {
    "sharma-maggi": [offer("sharma"), offer("gupta")],
    "gupta-maggi": [offer("sharma"), offer("gupta")],
    "sharma-parle": [offer("sharma", "sharma-parle")],
    "gupta-surf": [offer("gupta", "gupta-surf")],
  };
  const context = (overrides: Partial<RouteContext> = {}): RouteContext => ({
    distributors: [SHARMA, GUPTA],
    offersFor: (id) => OFFERS[id] ?? [],
    lastSupplierFor: () => null,
    currentDistributors: [],
    ...overrides,
  });
  const parsed = (lines: OrderLine[], clarifications: ParsedOrder["clarifications"] = []): ParsedOrder => ({
    lines,
    clarifications,
    removes_line_indexes: [],
  });

  it("assigns what it can and asks about the rest", () => {
    const result = routeParsed(
      parsed([
        line({ catalogue_item_id: "sharma-parle", item: "Parle-G" }),
        line({ catalogue_item_id: "gupta-surf", item: "Surf Excel" }),
        line(),
      ]),
      context(),
    );
    expect(result.lines.map((routed) => routed.distributor_id)).toEqual(["sharma", "gupta", null]);
    expect(result.clarifications).toEqual([
      {
        line_index: 2,
        question_hi: "Maggi Noodles किससे मंगाएं: Sharma Traders या Gupta Agency?",
        options: ["Sharma Traders", "Gupta Agency"],
        kind: "distributor",
      },
    ]);
  });

  it("moves a line to the last supplier's row of the same product", () => {
    const result = routeParsed(parsed([line()]), context({ lastSupplierFor: () => "gupta" }));
    expect(result.lines[0]).toMatchObject({ distributor_id: "gupta", catalogue_item_id: "gupta-maggi" });
    expect(result.clarifications).toEqual([]);
  });

  it("asks one question at a time: the product question first", () => {
    const asked = { line_index: 0, question_hi: "Maggi कौन सा pack?", options: ["70 g", "140 g"] };
    const result = routeParsed(parsed([line()], [asked]), context());
    expect(result.lines[0].distributor_id).toBeNull();
    expect(result.clarifications).toEqual([asked]);
  });

  it("keeps the distributor of the line a correction replaces", () => {
    const result = routeParsed(
      parsed([line({ replaces_line_index: 0, quantity: 3 })]),
      context({ lastSupplierFor: () => "sharma", currentDistributors: ["gupta"] }),
    );
    expect(result.lines[0]).toMatchObject({ distributor_id: "gupta", catalogue_item_id: "gupta-maggi" });
  });

  it("asks where to get an item that is in no catalogue", () => {
    const result = routeParsed(parsed([line({ catalogue_item_id: null, item: "Kurkure" })]), context());
    expect(result.lines[0].distributor_id).toBeNull();
    expect(result.clarifications[0].question_hi).toBe(
      "Kurkure अभी किसी catalogue में नहीं है। हटा दें, या Sharma Traders या Gupta Agency से मंगाएं?",
    );
    expect(result.clarifications[0].options[0]).toBe("हटा दो");
  });
});
