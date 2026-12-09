import { describe, expect, it } from "vitest";
import type { DraftLine, ParsedOrder } from "@/domain/schema";
import {
  MAX_ORDER_LINES,
  applyParsed,
  deltaVsLast,
  estimateTotal,
  lineTotal,
  looksLikeAnswer,
  pickUnique,
  quantityFromAnswer,
  sanitizeLines,
  spokenPhrase,
  type CatalogueInfo,
} from "@/lib/orders/compute";

const draft = (overrides: Partial<DraftLine> = {}): DraftLine => ({
  raw_phrase: "Parle-G छोटा 2 carton",
  brand: "Parle",
  item: "Parle-G",
  variant: null,
  pack_size: "small",
  quantity: 2,
  unit: "carton",
  catalogue_item_id: "sku-parle",
  confidence: 0.9,
  clarification: null,
  resolved_by: "auto",
  distributor_id: null,
  ...overrides,
});

const catalogue = new Map<string, CatalogueInfo>([
  ["sku-parle", { id: "sku-parle", label: "Parle-G 65 g", mrp: 5, case_size: 144 }],
  ["sku-lux", { id: "sku-lux", label: "Lux Soap Rose 100 g", mrp: 35, case_size: 72 }],
  ["sku-sugar", { id: "sku-sugar", label: "Sugar", mrp: 46, case_size: null }],
]);
const known = new Set(catalogue.keys());

describe("sanitizeLines and distributors", () => {
  const ROW_OF: Record<string, string> = { "sku-parle": "sharma", "sku-lux": "gupta" };
  const check = { of: (id: string) => ROW_OF[id], allowed: new Set(["sharma", "gupta"]) };
  const asking = {
    question_hi: "Parle-G किससे मंगाएं: Sharma Traders या Gupta Agency?",
    options: ["Sharma Traders", "Gupta Agency"],
    kind: "distributor" as const,
  };

  it("gives a matched line its catalogue row's distributor", () => {
    const [line] = sanitizeLines([draft({ distributor_id: "gupta" })], known, check)!;
    expect(line.distributor_id).toBe("sharma");
  });

  it("keeps an unmatched line's distributor only if it is one of the shop's", () => {
    const [kept] = sanitizeLines([draft({ catalogue_item_id: null, distributor_id: "gupta" })], known, check)!;
    expect(kept.distributor_id).toBe("gupta");
    const [dropped] = sanitizeLines([draft({ catalogue_item_id: null, distributor_id: "elsewhere" })], known, check)!;
    expect(dropped.distributor_id).toBeNull();
  });

  it("leaves the distributor open while it is asked, or still to be asked", () => {
    const [open] = sanitizeLines([draft({ distributor_id: "sharma", clarification: asking, resolved_by: null })], known, check)!;
    expect(open).toMatchObject({ distributor_id: null, clarification: asking, resolved_by: null });
    const [later] = sanitizeLines([draft({ distributor_id: null, quantity: null })], known, check)!;
    expect(later.distributor_id).toBeNull();
  });

  it("gives a line from an older screen, sent with no distributor field, its row's", () => {
    const { distributor_id: _ignored, ...old } = draft();
    void _ignored;
    const [line] = sanitizeLines([old], known, check)!;
    expect(line.distributor_id).toBe("sharma");
  });
});

describe("sanitizeLines", () => {
  it("keeps a valid line", () => {
    expect(sanitizeLines([draft()], known)).toEqual([draft()]);
  });

  it("rejects a malformed list outright", () => {
    expect(sanitizeLines("nope", known)).toBeNull();
    expect(sanitizeLines([null], known)).toBeNull();
    expect(sanitizeLines([draft({ item: "  " })], known)).toBeNull();
    expect(sanitizeLines([{ ...draft(), unit: "truckload" }], known)).toBeNull();
    expect(sanitizeLines(Array.from({ length: MAX_ORDER_LINES + 1 }, () => draft()), known)).toBeNull();
  });

  it("drops a catalogue id from another catalogue", () => {
    const [line] = sanitizeLines([draft({ catalogue_item_id: "someone-elses" })], known)!;
    expect(line.catalogue_item_id).toBeNull();
  });

  it("turns a bad quantity into a question", () => {
    for (const quantity of [0, -1, 10_001, Number.NaN]) {
      const [line] = sanitizeLines([draft({ quantity })], known)!;
      expect(line.quantity).toBeNull();
      expect(line.clarification).toEqual({ question_hi: "Parle-G कितने carton?", options: [] });
      expect(line.resolved_by).toBeNull();
    }
  });

  it("clamps confidence and trims a question's options", () => {
    const [line] = sanitizeLines(
      [
        {
          ...draft({ confidence: 7 }),
          clarification: { question_hi: "Matic या normal?", options: ["Matic", "Normal", "Bar", "Liquid", "Powder", 5] },
        },
      ],
      known,
    )!;
    expect(line.confidence).toBe(1);
    expect(line.clarification?.options).toEqual(["Matic", "Normal", "Bar", "Liquid"]);
    expect(line.resolved_by).toBeNull();
  });
});

describe("applyParsed", () => {
  const parsedLine = (overrides: Partial<ParsedOrder["lines"][number]> = {}) => ({
    raw_phrase: "Maggi 8 carton",
    brand: "Maggi",
    item: "Maggi Noodles",
    variant: null,
    pack_size: null,
    quantity: 8,
    unit: "carton" as const,
    needs_quantity: false,
    catalogue_item_id: null,
    confidence: 0.9,
    replaces_line_index: null,
    ...overrides,
  });

  it("brings each routed line's distributor, and a distributor question's kind", () => {
    const result = applyParsed([], {
      lines: [
        { ...parsedLine(), distributor_id: "gupta" },
        { ...parsedLine({ item: "Kurkure" }), distributor_id: null },
      ],
      clarifications: [
        { line_index: 1, question_hi: "Kurkure किससे मंगाएं?", options: ["Sharma Traders", "Gupta Agency"], kind: "distributor" },
      ],
      removes_line_indexes: [],
      unavailable: [],
      pending: [],
    });
    expect(result.map((line) => line.distributor_id)).toEqual(["gupta", null]);
    expect(result[1].clarification).toEqual({
      question_hi: "Kurkure किससे मंगाएं?",
      options: ["Sharma Traders", "Gupta Agency"],
      kind: "distributor",
    });
  });

  it("appends new lines and attaches their questions", () => {
    const result = applyParsed([draft()], {
      lines: [parsedLine({ quantity: null })],
      clarifications: [{ line_index: 0, question_hi: "Maggi कितने carton?", options: [] }],
      removes_line_indexes: [],
    });
    expect(result).toHaveLength(2);
    expect(result[1].clarification?.question_hi).toBe("Maggi कितने carton?");
    expect(result[1].resolved_by).toBeNull();
  });

  it("replaces the line a correction points at", () => {
    const result = applyParsed([draft(), draft({ item: "Maggi Noodles", quantity: 5 })], {
      lines: [parsedLine({ replaces_line_index: 1 })],
      clarifications: [],
      removes_line_indexes: [],
    });
    expect(result).toHaveLength(2);
    expect(result[1]).toMatchObject({ item: "Maggi Noodles", quantity: 8, resolved_by: "auto" });
  });

  it("appends when the replacement index is out of range", () => {
    expect(
      applyParsed([draft()], {
        lines: [parsedLine({ replaces_line_index: 9 })],
        clarifications: [],
        removes_line_indexes: [],
      }),
    ).toHaveLength(2);
  });

  const three = () => [
    draft({ item: "Parle-G" }),
    draft({ item: "Maggi Noodles" }),
    draft({ item: "Tata Salt" }),
  ];

  it("takes off the lines he asked to remove", () => {
    const result = applyParsed(three(), { lines: [], clarifications: [], removes_line_indexes: [1] });
    expect(result.map((line) => line.item)).toEqual(["Parle-G", "Tata Salt"]);
  });

  it("removes by the positions the order had, then adds what is new at the end", () => {
    const result = applyParsed(three(), {
      lines: [parsedLine({ item: "Yippee Noodles" })],
      clarifications: [],
      removes_line_indexes: [0, 2],
    });
    expect(result.map((line) => line.item)).toEqual(["Maggi Noodles", "Yippee Noodles"]);
  });

  it("keeps a line that was corrected in the same breath", () => {
    const result = applyParsed(three(), {
      lines: [parsedLine({ item: "Maggi Noodles", quantity: 8, replaces_line_index: 1 })],
      clarifications: [],
      removes_line_indexes: [1],
    });
    expect(result).toHaveLength(3);
    expect(result[1]).toMatchObject({ item: "Maggi Noodles", quantity: 8 });
  });

  it("ignores positions that are not on the order, and an old result with no list", () => {
    expect(applyParsed(three(), { lines: [], clarifications: [], removes_line_indexes: [7, -1] })).toHaveLength(3);
    const old = { lines: [], clarifications: [] } as unknown as Parameters<typeof applyParsed>[1];
    expect(applyParsed(three(), old)).toHaveLength(3);
  });

  it("lets a re-said line take the place of the one that was waiting", () => {
    const waiting = draft({
      item: "टाइगर बिस्किट",
      clarification: { question_hi: "नाम फिर से बोलिये?", options: [] },
      resolved_by: null,
    });
    const result = applyParsed([waiting, draft({ item: "Parle-G" })], {
      lines: [parsedLine({ item: "Tiger Biscuit", quantity: 2, replaces_line_index: 0 })],
      clarifications: [],
      removes_line_indexes: [],
    });
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ item: "Tiger Biscuit", clarification: null, resolved_by: "auto" });
  });
});

describe("totals", () => {
  it("converts cartons and dozens to selling units", () => {
    expect(lineTotal(draft(), catalogue.get("sku-parle"))).toBe(2 * 144 * 5);
    expect(lineTotal(draft({ unit: "dozen", quantity: 3, catalogue_item_id: "sku-lux" }), catalogue.get("sku-lux"))).toBe(3 * 12 * 35);
    expect(lineTotal(draft({ unit: "kg", quantity: 50, catalogue_item_id: "sku-sugar" }), catalogue.get("sku-sugar"))).toBe(2300);
  });

  it("cannot price an unmatched line or one without a quantity", () => {
    expect(lineTotal(draft(), undefined)).toBeNull();
    expect(lineTotal(draft({ quantity: null }), catalogue.get("sku-parle"))).toBeNull();
  });

  it("sums only the lines it can price", () => {
    const lines = [draft(), draft({ catalogue_item_id: null }), draft({ unit: "kg", quantity: 10, catalogue_item_id: "sku-sugar" })];
    expect(estimateTotal(lines, catalogue)).toBe(1440 + 460);
  });
});

describe("deltaVsLast", () => {
  const last = [draft({ quantity: 2 })];
  it("compares with the same product on the last order", () => {
    expect(deltaVsLast(draft({ quantity: 2 }), last, catalogue)).toBe("same");
    expect(deltaVsLast(draft({ quantity: 3 }), last, catalogue)).toBe("more");
    expect(deltaVsLast(draft({ quantity: 1 }), last, catalogue)).toBe("less");
    expect(deltaVsLast(draft({ catalogue_item_id: "sku-lux" }), last, catalogue)).toBe("new");
    expect(deltaVsLast(draft({ quantity: null }), last, catalogue)).toBeNull();
  });

  it("compares across units: 1 carton of 144 is more than 100 pieces", () => {
    expect(deltaVsLast(draft({ quantity: 1 }), [draft({ quantity: 100, unit: "piece" })], catalogue)).toBe("more");
  });

  it("falls back to item and pack when a line has no catalogue id", () => {
    const unmatched = draft({ catalogue_item_id: null });
    expect(deltaVsLast(unmatched, [draft({ catalogue_item_id: null, quantity: 2 })], catalogue)).toBe("same");
  });

  it("knows one product in two distributors' catalogues by its product key", () => {
    const shared = new Map<string, CatalogueInfo>([
      ["sharma-maggi", { id: "sharma-maggi", label: "Maggi 70 g", mrp: 14, case_size: 96, distributor_id: "sharma", product_key: "BKO-0001" }],
      ["gupta-maggi", { id: "gupta-maggi", label: "Maggi 70 g", mrp: 14, case_size: 96, distributor_id: "gupta", product_key: "BKO-0001" }],
    ]);
    const now = draft({ catalogue_item_id: "gupta-maggi", quantity: 2 });
    expect(deltaVsLast(now, [draft({ catalogue_item_id: "sharma-maggi", quantity: 2 })], shared)).toBe("same");
    expect(deltaVsLast(now, [draft({ catalogue_item_id: "sharma-maggi", quantity: 1 })], shared)).toBe("more");
  });
});

describe("answers", () => {
  it.each([
    ["26", 26],
    ["26 piece", 26],
    ["छब्बीस", 26],
    ["हाँ 10 carton", 10],
    ["12.", 12],
  ])("reads %s as a quantity", (answer, expected) => {
    expect(quantityFromAnswer(answer)).toBe(expected);
  });

  it.each(["Matic", "Maggi 2 carton", "2 या 3", "", "0", "99999", "70 g", "1 kg", "250 ग्राम", "2 litre"])(
    "does not read %s as a quantity",
    (answer) => {
      expect(quantityFromAnswer(answer)).toBeNull();
    },
  );

  it("picks a candidate only when it clearly leads", () => {
    const a = { catalogue_item_id: "a", label: "A", score: 1 };
    expect(pickUnique([a, { catalogue_item_id: "b", label: "B", score: 0.8 }])).toBe(a);
    expect(pickUnique([a])).toBe(a);
    expect(pickUnique([a, { catalogue_item_id: "b", label: "B", score: 0.97 }])).toBeNull();
    expect(pickUnique([{ ...a, score: 0.4 }])).toBeNull();
    expect(pickUnique([])).toBeNull();
  });

  it("treats only short replies as answers", () => {
    expect(looksLikeAnswer("Matic")).toBe(true);
    expect(looksLikeAnswer("Easy Wash वाला")).toBe(true);
    expect(looksLikeAnswer("Maggi 2 carton और Kurkure 1 carton")).toBe(false);
    expect(looksLikeAnswer("  ")).toBe(false);
  });

  it("recovers the spoken product phrase of a line", () => {
    expect(spokenPhrase(draft({ raw_phrase: "Surf Excel 1 kg 12 piece" }))).toBe("surf excel 1 kg");
    expect(spokenPhrase(draft({ raw_phrase: "", item: "Amul Butter" }))).toBe("amul butter");
  });
});
