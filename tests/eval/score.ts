import { catalogueIdForCode } from "@/domain/catalogueId.mjs";
import type { ParsedOrder } from "@/domain/schema";

/** One expected line in tests/phrases.json. A field left out is not checked. */
export type ExpectedLine = {
  /** The line's brand + item + variant must contain at least one of these. */
  item_any: string[];
  pack_size?: string | null;
  quantity: number | null;
  unit?: string;
  /** The line must have a clarification. */
  clarify?: boolean;
  replaces_line_index?: number | null;
  /** Catalogue code the line must resolve to; null means it must stay unmatched. */
  sku?: string | null;
};

export type Phrase = {
  id: number;
  transcript: string;
  note?: string;
  current_lines?: SlimLine[];
  last_order_lines?: SlimLine[];
  expect: ExpectedLine[];
  /** Positions in current_lines he asks to take off. Left out means none. */
  expect_removes?: number[];
};

export type SlimLine = {
  brand: string | null;
  item: string;
  variant: string | null;
  pack_size: string | null;
  quantity: number | null;
  unit: string;
  /** In current_lines: still waiting on him (an open question, or no catalogue match). */
  unresolved?: boolean;
};

/** "250 gram", "250 gm", "250g" all become "250g"; "1 ltr" becomes "1litre". */
export function normalisePack(pack: string | null): string | null {
  if (pack === null) return null;
  return pack
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/(grams?|gms?|gm)$/, "g")
    .replace(/(kgs|kilos?|kilograms?)$/, "kg")
    .replace(/(millilitres?|milliliters?)$/, "ml")
    .replace(/(litres?|liters?|ltrs?|(?<!m)l)$/, "litre")
    .replace(/^chhota$|^chota$/, "small")
    .replace(/^bada$|^bara$/, "large");
}

/** Returns the reasons a parse misses its expectation; empty means it passes. */
export function scorePhrase(
  expected: ExpectedLine[],
  actual: ParsedOrder,
  /** False when the run had no catalogue, so sku expectations cannot be met. */
  checkCatalogue = true,
  /** Positions the parse should take off the order; anything else is a miss. */
  expectedRemoves: number[] = [],
): string[] {
  const problems: string[] = [];
  const show = (indexes: number[]) => (indexes.length > 0 ? indexes.join(", ") : "none");
  const removed = [...(actual.removes_line_indexes ?? [])].sort((a, b) => a - b);
  const wanted = [...expectedRemoves].sort((a, b) => a - b);
  if (show(removed) !== show(wanted)) {
    problems.push(`removed line(s) ${show(removed)}, expected ${show(wanted)}`);
  }
  if (actual.lines.length !== expected.length) {
    problems.push(`expected ${expected.length} line(s), got ${actual.lines.length}`);
    return problems;
  }

  expected.forEach((want, index) => {
    const got = actual.lines[index];
    const name = [got.brand, got.item, got.variant].filter(Boolean).join(" ").toLowerCase();
    if (!want.item_any.some((keyword) => name.includes(keyword.toLowerCase()))) {
      problems.push(`line ${index}: item "${name}" matches none of ${want.item_any.join(", ")}`);
    }
    if (got.quantity !== want.quantity) {
      problems.push(`line ${index}: quantity ${got.quantity}, expected ${want.quantity}`);
    }
    if (want.unit !== undefined && got.unit !== want.unit) {
      problems.push(`line ${index}: unit ${got.unit}, expected ${want.unit}`);
    }
    if (
      want.pack_size !== undefined &&
      normalisePack(got.pack_size) !== normalisePack(want.pack_size)
    ) {
      problems.push(`line ${index}: pack_size ${got.pack_size}, expected ${want.pack_size}`);
    }
    const needsCatalogue = want.sku === null;
    if (want.clarify && (checkCatalogue || !needsCatalogue) && !actual.clarifications.some((c) => c.line_index === index)) {
      problems.push(`line ${index}: expected a clarification`);
    }
    if (want.sku !== undefined && checkCatalogue) {
      // The CSV code is the product; each distributor has its own row of it
      // (scripts/lib.mjs), and either is the right product.
      const wantIds: (string | null)[] =
        want.sku === null
          ? [null]
          : [catalogueIdForCode(want.sku), catalogueIdForCode(want.sku.replace(/^BKO-/, "GUP-"))];
      if (!wantIds.includes(got.catalogue_item_id)) {
        problems.push(
          `line ${index}: catalogue item ${got.catalogue_item_id ?? "none"}, expected ${want.sku ?? "none"}`,
        );
      }
    }
    if (
      want.replaces_line_index !== undefined &&
      got.replaces_line_index !== want.replaces_line_index
    ) {
      problems.push(
        `line ${index}: replaces_line_index ${got.replaces_line_index}, expected ${want.replaces_line_index}`,
      );
    }
  });
  return problems;
}
