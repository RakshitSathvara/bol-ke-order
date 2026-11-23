import { describe, expect, it } from "vitest";
import { UNITS, type ParsedOrder } from "@/domain/schema";
import phrases from "./phrases.json";
import { normalisePack, scorePhrase, type Phrase } from "./eval/score";

const set = phrases as Phrase[];

describe("phrase set", () => {
  it("has at least 30 phrases with unique ids and valid units", () => {
    expect(set.length).toBeGreaterThanOrEqual(30);
    expect(new Set(set.map((p) => p.id)).size).toBe(set.length);
    for (const phrase of set) {
      expect(phrase.transcript.trim()).not.toBe("");
      // A line to take off must be one of the lines the case starts with.
      for (const index of phrase.expect_removes ?? []) {
        expect(index).toBeGreaterThanOrEqual(0);
        expect(index).toBeLessThan((phrase.current_lines ?? []).length);
      }
      for (const line of phrase.expect) {
        expect(line.item_any.length).toBeGreaterThan(0);
        if (line.unit !== undefined) expect(UNITS).toContain(line.unit);
      }
    }
  });
});

describe("scorePhrase", () => {
  const actual: ParsedOrder = {
    lines: [
      {
        raw_phrase: "Red Label चाय 250 gram 10 packet",
        brand: "Brooke Bond",
        item: "Red Label Tea",
        variant: null,
        pack_size: "250 gm",
        quantity: 10,
        unit: "packet",
        needs_quantity: false,
        catalogue_item_id: null,
        confidence: 0.9,
        replaces_line_index: null,
      },
    ],
    clarifications: [],
    removes_line_indexes: [],
  };

  it("passes a match, treating pack spellings as equal", () => {
    expect(
      scorePhrase([{ item_any: ["red label"], pack_size: "250 g", quantity: 10, unit: "packet" }], actual),
    ).toEqual([]);
  });

  it("reports each mismatch", () => {
    const problems = scorePhrase(
      [{ item_any: ["taj mahal"], pack_size: "500 g", quantity: 12, unit: "box", clarify: true }],
      actual,
    );
    expect(problems).toHaveLength(5);
    expect(scorePhrase([], actual)).toEqual(["expected 0 line(s), got 1"]);
  });

  it("checks the lines taken off, and expects none unless the case says so", () => {
    const removing: ParsedOrder = { lines: [], clarifications: [], removes_line_indexes: [1] };
    expect(scorePhrase([], removing, true, [1])).toEqual([]);
    expect(scorePhrase([], removing)).toEqual(["removed line(s) 1, expected none"]);
    expect(scorePhrase([], { ...removing, removes_line_indexes: [] }, true, [1])).toEqual([
      "removed line(s) none, expected 1",
    ]);
  });

  it("normalises pack sizes", () => {
    expect(normalisePack("250 Gram")).toBe("250g");
    expect(normalisePack("1 Ltr")).toBe("1litre");
    expect(normalisePack("1 kg")).toBe("1kg");
    expect(normalisePack("500 ml")).toBe("500ml");
    expect(normalisePack("chhota")).toBe("small");
    expect(normalisePack(null)).toBeNull();
  });
});
