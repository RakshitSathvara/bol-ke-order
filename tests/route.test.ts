import { describe, expect, it } from "vitest";
import type { OrderLine, ParsedOrder } from "@/domain/schema";
import {
  distributorQuestion,
  routeLine,
  routeParsed,
  unavailableQuestion,
  unavailableSpeech,
  type Offer,
  type RouteContext,
} from "@/lib/orders/route";

const SHARMA = { id: "sharma", name: "Sharma Traders" };
const GUPTA = { id: "gupta", name: "Gupta Agency" };
const BOTH = [SHARMA.id, GUPTA.id];

/** A distributor's row for Maggi, unless another row is named; in stock unless said. */
const offer = (distributor_id: string, catalogue_item_id = `${distributor_id}-maggi`, in_stock = true): Offer => ({
  distributor_id,
  catalogue_item_id,
  in_stock,
});
const outOfStock = (distributor_id: string, catalogue_item_id = `${distributor_id}-maggi`) =>
  offer(distributor_id, catalogue_item_id, false);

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

  it("says an item no catalogue has is not available, whoever the shop buys from", () => {
    expect(route({})).toEqual({ kind: "unavailable" });
    expect(route({ shopDistributors: ["sharma"] })).toEqual({ kind: "unavailable" });
    expect(route({ current: "gupta" })).toEqual({ kind: "unavailable" });
  });

  it("says a product out of stock with everyone who has it is not available", () => {
    expect(route({ offers: [outOfStock("sharma"), outOfStock("gupta")], lastSupplier: "sharma" })).toEqual({
      kind: "unavailable",
    });
  });

  it("asks when the usual distributor is out of stock, and never switches by itself", () => {
    const offers = [outOfStock("sharma"), offer("gupta")];
    const expected = { kind: "out", out_at: "sharma", catalogue_item_id: "sharma-maggi", distributor_ids: ["gupta"] };
    expect(route({ offers, lastSupplier: "sharma" })).toEqual(expected);
    expect(route({ offers, current: "sharma" })).toEqual(expected);
    // No usual distributor: the one that has it.
    expect(route({ offers })).toMatchObject({ kind: "assigned", distributor_id: "gupta" });
  });
});

describe("questions and speech", () => {
  it("names the distributors to choose from, which are also the tap answers", () => {
    expect(distributorQuestion("Maggi", [SHARMA, GUPTA])).toEqual({
      question_hi: "Maggi किससे मंगाएं: Sharma Traders या Gupta Agency?",
      options: ["Sharma Traders", "Gupta Agency"],
      kind: "distributor",
    });
  });

  it("asks whether to keep for later or take off a line no distributor has", () => {
    expect(unavailableQuestion("Maggi")).toEqual({
      question_hi: "Maggi अभी किसी agency के पास नहीं है। बाद के लिए रखें या हटा दें?",
      options: ["बाद के लिए रखो", "हटा दो"],
      kind: "unavailable",
    });
  });

  it("says which items were left off", () => {
    expect(unavailableSpeech(["Urad Dal"])).toBe("Urad Dal अभी available नहीं है। Pending orders में रख दिया।");
    expect(unavailableSpeech(["Urad Dal", "Kurkure", "Maggi 70 g"])).toBe(
      "Urad Dal, Kurkure और Maggi 70 g अभी available नहीं हैं। Pending orders में रख दिए।",
    );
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

  it("leaves off an item that is in no catalogue, and names it", () => {
    const result = routeParsed(
      parsed([line({ catalogue_item_id: null, item: "Urad Dal", pack_size: null })]),
      context(),
    );
    expect(result.lines).toEqual([]);
    expect(result.clarifications).toEqual([]);
    expect(result.unavailable).toEqual(["Urad Dal"]);
  });

  it("leaves off a product out of stock everywhere, named as the catalogue writes it", () => {
    const result = routeParsed(
      parsed([line()]),
      context({
        offersFor: () => [outOfStock("sharma"), outOfStock("gupta")],
        labelFor: () => "Maggi 2-Minute Noodles Masala 70 g",
      }),
    );
    expect(result.lines).toEqual([]);
    expect(result.unavailable).toEqual(["Maggi 2-Minute Noodles Masala 70 g"]);
  });

  it("keeps each question on its own line when a line before it is left off", () => {
    const asked = { line_index: 1, question_hi: "Parle-G कितने carton?", options: [] };
    const result = routeParsed(
      parsed(
        [
          line({ catalogue_item_id: null, item: "Urad Dal", pack_size: null }),
          line({ catalogue_item_id: "sharma-parle", item: "Parle-G", quantity: null, needs_quantity: true }),
        ],
        [asked],
      ),
      context(),
    );
    expect(result.lines.map((routed) => routed.item)).toEqual(["Parle-G"]);
    expect(result.clarifications).toEqual([{ ...asked, line_index: 0 }]);
    expect(result.unavailable).toEqual(["Urad Dal"]);
  });

  it("leaves off a line asked about whose product no catalogue has anything like", () => {
    const asked = { line_index: 0, question_hi: "उड़द दाल catalogue में नहीं मिली, फिर से बोलिए", options: [] };
    const result = routeParsed(
      parsed([line({ catalogue_item_id: null, item: "उड़द दाल", pack_size: null })], [asked]),
      context({ inNoCatalogue: new Set([0]) }),
    );
    expect(result.lines).toEqual([]);
    expect(result.clarifications).toEqual([]);
    expect(result.unavailable).toEqual(["उड़द दाल"]);
  });

  it("keeps a line not yet tied to a product while it is asked which one", () => {
    const asked = { line_index: 0, question_hi: "Surf Excel 1 kg, Easy Wash या Matic?", options: ["Easy Wash", "Matic"] };
    const result = routeParsed(parsed([line({ catalogue_item_id: null, item: "Surf Excel" })], [asked]), context());
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0].distributor_id).toBeNull();
    expect(result.clarifications).toEqual([asked]);
    expect(result.unavailable).toEqual([]);
  });
});
