import type { Clarification, OrderLine, ParsedOrder } from "@/domain/schema";

/**
 * Model output is never trusted blindly (OWASP LLM05). Structured output
 * guarantees the shape; this checks the values, in code:
 * - a catalogue id must be one of the candidates we offered
 * - a quantity must be a sensible positive number
 * - indexes must point at real lines
 * - a line he asked to take off must be one that is on the order
 * A rejected value becomes a clarification, never a silent guess.
 */

export const MAX_LINES = 40;
export const MAX_QUANTITY = 10_000;
const MAX_OPTIONS = 3;
const MAX_TEXT = 200;

export type ValidateContext = {
  /** Catalogue ids offered to the model for this utterance. */
  candidateIds: ReadonlySet<string>;
  /** Number of lines already on the order; bounds replaces_line_index. */
  currentLineCount: number;
};

const clip = (text: string) => text.trim().slice(0, MAX_TEXT);
const clipOrNull = (text: string | null) => {
  const clipped = text === null ? "" : clip(text);
  return clipped === "" ? null : clipped;
};

function quantityQuestion(line: OrderLine): string {
  return `${line.item} कितने ${line.unit}?`;
}

export function validateParsedOrder(
  parsed: ParsedOrder,
  context: ValidateContext,
): ParsedOrder {
  const lines: OrderLine[] = [];
  // Position in the model's output -> position in our cleaned output.
  const indexMap = new Map<number, number>();

  parsed.lines.slice(0, MAX_LINES).forEach((raw, originalIndex) => {
    const item = clip(raw.item);
    if (item === "") return; // nothing to order

    const quantityOk =
      raw.quantity !== null &&
      Number.isFinite(raw.quantity) &&
      raw.quantity > 0 &&
      raw.quantity <= MAX_QUANTITY;

    const replaces =
      raw.replaces_line_index !== null &&
      Number.isInteger(raw.replaces_line_index) &&
      raw.replaces_line_index >= 0 &&
      raw.replaces_line_index < context.currentLineCount
        ? raw.replaces_line_index
        : null;

    indexMap.set(originalIndex, lines.length);
    lines.push({
      raw_phrase: clip(raw.raw_phrase),
      brand: clipOrNull(raw.brand),
      item,
      variant: clipOrNull(raw.variant),
      pack_size: clipOrNull(raw.pack_size),
      quantity: quantityOk ? raw.quantity : null,
      unit: raw.unit,
      needs_quantity: !quantityOk,
      catalogue_item_id:
        raw.catalogue_item_id !== null &&
        context.candidateIds.has(raw.catalogue_item_id)
          ? raw.catalogue_item_id
          : null,
      confidence: Number.isFinite(raw.confidence)
        ? Math.min(1, Math.max(0, raw.confidence))
        : 0,
      replaces_line_index: replaces,
    });
  });

  const clarifications: Clarification[] = [];
  const asked = new Set<number>();
  for (const raw of parsed.clarifications) {
    const lineIndex = indexMap.get(raw.line_index);
    const question = clip(raw.question_hi);
    if (lineIndex === undefined || question === "" || asked.has(lineIndex)) continue;
    asked.add(lineIndex);
    clarifications.push({
      line_index: lineIndex,
      question_hi: question,
      options: raw.options.map(clip).filter(Boolean).slice(0, MAX_OPTIONS),
    });
  }

  // Every line without a usable quantity gets asked about, even if the model forgot.
  lines.forEach((line, index) => {
    if (line.needs_quantity && !asked.has(index)) {
      asked.add(index);
      clarifications.push({
        line_index: index,
        question_hi: quantityQuestion(line),
        options: [],
      });
    }
  });

  clarifications.sort((a, b) => a.line_index - b.line_index);

  // Lines he asked to take off: real positions only, each once. A line that is
  // corrected in the same breath stays; the correction wins.
  const corrected = new Set(lines.map((line) => line.replaces_line_index));
  const removes = [...new Set(parsed.removes_line_indexes ?? [])]
    .filter(
      (index) =>
        Number.isInteger(index) &&
        index >= 0 &&
        index < context.currentLineCount &&
        !corrected.has(index),
    )
    .sort((a, b) => a - b);

  return { lines, clarifications, removes_line_indexes: removes };
}
