import { describe, expect, it } from "vitest";
import type { OrderLine, ParsedOrder } from "@/domain/schema";
import { MAX_LINES, validateParsedOrder } from "@/lib/parse/validate";

const line = (overrides: Partial<OrderLine> = {}): OrderLine => ({
  raw_phrase: "Parle-G छोटा 2 carton",
  brand: "Parle",
  item: "Parle-G",
  variant: null,
  pack_size: "small",
  quantity: 2,
  unit: "carton",
  needs_quantity: false,
  catalogue_item_id: null,
  confidence: 0.9,
  replaces_line_index: null,
  ...overrides,
});

const context = { candidateIds: new Set(["sku-1"]), currentLineCount: 1 };
type Input = Omit<ParsedOrder, "removes_line_indexes"> & { removes_line_indexes?: number[] };
const check = (parsed: Input, ctx = context) =>
  validateParsedOrder({ removes_line_indexes: [], ...parsed }, ctx);

describe("validateParsedOrder", () => {
  it("passes a clean line through unchanged", () => {
    const result = check({ lines: [line()], clarifications: [] });
    expect(result).toEqual({ lines: [line()], clarifications: [], removes_line_indexes: [] });
  });

  it("drops a catalogue id that was never offered", () => {
    const offered = check({ lines: [line({ catalogue_item_id: "sku-1" })], clarifications: [] });
    expect(offered.lines[0].catalogue_item_id).toBe("sku-1");
    const invented = check({ lines: [line({ catalogue_item_id: "sku-999" })], clarifications: [] });
    expect(invented.lines[0].catalogue_item_id).toBeNull();
  });

  it.each([0, -3, 10_001, Number.NaN, Number.POSITIVE_INFINITY])(
    "turns quantity %s into a question, not an order",
    (quantity) => {
      const result = check({ lines: [line({ quantity })], clarifications: [] });
      expect(result.lines[0]).toMatchObject({ quantity: null, needs_quantity: true });
      expect(result.clarifications).toEqual([
        { line_index: 0, question_hi: "Parle-G कितने carton?", options: [] },
      ]);
    },
  );

  it("asks about a missing quantity even when the model did not", () => {
    const result = check({
      lines: [line(), line({ item: "Amul Butter", quantity: null, unit: "piece", needs_quantity: false })],
      clarifications: [],
    });
    expect(result.lines[1].needs_quantity).toBe(true);
    expect(result.clarifications).toEqual([
      { line_index: 1, question_hi: "Amul Butter कितने piece?", options: [] },
    ]);
  });

  it("keeps the model's own question and does not ask twice", () => {
    const result = check({
      lines: [line({ quantity: null })],
      clarifications: [{ line_index: 0, question_hi: "Parle-G कितने carton चाहिए?", options: [] }],
    });
    expect(result.clarifications).toHaveLength(1);
    expect(result.clarifications[0].question_hi).toBe("Parle-G कितने carton चाहिए?");
  });

  it("clamps confidence and rejects an out-of-range replacement index", () => {
    const result = check({
      lines: [
        line({ confidence: 1.7, replaces_line_index: 0 }),
        line({ confidence: -1, replaces_line_index: 5 }),
        line({ confidence: Number.NaN, replaces_line_index: -1 }),
      ],
      clarifications: [],
    });
    expect(result.lines.map((l) => l.confidence)).toEqual([1, 0, 0]);
    expect(result.lines.map((l) => l.replaces_line_index)).toEqual([0, null, null]);
  });

  it("drops empty items and re-points clarifications at the surviving lines", () => {
    const result = check({
      lines: [line({ item: "  " }), line({ item: "Surf Excel" })],
      clarifications: [
        { line_index: 0, question_hi: "यह क्या है?", options: [] },
        { line_index: 1, question_hi: "Surf Excel, Matic या normal?", options: ["Matic", "Normal", "Easy Wash", "Bar"] },
        { line_index: 7, question_hi: "कहीं नहीं", options: [] },
      ],
    });
    expect(result.lines.map((l) => l.item)).toEqual(["Surf Excel"]);
    expect(result.clarifications).toEqual([
      { line_index: 0, question_hi: "Surf Excel, Matic या normal?", options: ["Matic", "Normal", "Easy Wash"] },
    ]);
  });

  it("caps the number of lines and the length of text", () => {
    const many = check({
      lines: Array.from({ length: MAX_LINES + 20 }, () => line()),
      clarifications: [],
    });
    expect(many.lines).toHaveLength(MAX_LINES);
    const long = check({ lines: [line({ item: "x".repeat(5000) })], clarifications: [] });
    expect(long.lines[0].item).toHaveLength(200);
  });

  describe("lines he asked to take off", () => {
    const three = { ...context, currentLineCount: 3 };

    it("keeps positions that are on the order, each once and in order", () => {
      const result = check({ lines: [], clarifications: [], removes_line_indexes: [2, 0, 2] }, three);
      expect(result.removes_line_indexes).toEqual([0, 2]);
    });

    it("drops positions that are not on the order", () => {
      const result = check({ lines: [], clarifications: [], removes_line_indexes: [3, -1, 1.5, 1] }, three);
      expect(result.removes_line_indexes).toEqual([1]);
    });

    it("keeps a line that is corrected in the same breath", () => {
      const result = check(
        { lines: [line({ replaces_line_index: 1 })], clarifications: [], removes_line_indexes: [1, 2] },
        three,
      );
      expect(result.removes_line_indexes).toEqual([2]);
    });

    it("treats a missing list as nothing to remove", () => {
      const old = { lines: [line()], clarifications: [] } as unknown as ParsedOrder;
      expect(validateParsedOrder(old, three).removes_line_indexes).toEqual([]);
    });
  });
});
