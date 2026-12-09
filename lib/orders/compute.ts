import {
  UNITS,
  type Delta,
  type DraftLine,
  type LineQuestion,
  type ParsedOrder,
  type RoutedLine,
  type RoutedOrder,
  type Unit,
} from "@/domain/schema";
import type { CatalogueCandidate } from "@/lib/adapters/parseOrder";
import { PACK_UNITS, splitPhrases } from "@/lib/match/phrases";
import { MAX_QUANTITY } from "@/lib/parse/validate";

/**
 * Order arithmetic and checks, all in code. The model extracts lines and
 * phrases questions; every number the shopkeeper sees comes from here.
 */

export const MAX_ORDER_LINES = 60;
const MAX_TEXT = 200;

/** What the totals need to know about a catalogue row. */
export type CatalogueInfo = {
  id: string;
  label: string;
  mrp: number | null;
  case_size: number | null;
  /** Selling units in a box; null when the agency has not given it. */
  box_size?: number | null;
  /** The pack ("2 kg"); null for goods sold loose by weight. */
  pack_size?: string | null;
  /** What one of it is called: piece, packet, kg. */
  unit?: Unit;
  /** Whose catalogue row this is. */
  distributor_id?: string;
  /** Shared by every distributor's row for the same product; null for a product of its own. */
  product_key?: string | null;
  /** False while its distributor has it marked out of stock. */
  in_stock?: boolean;
};

const text = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().slice(0, MAX_TEXT);
  return trimmed === "" ? null : trimmed;
};

function question(value: unknown): LineQuestion | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as { question_hi?: unknown; options?: unknown; kind?: unknown };
  const questionHi = text(raw.question_hi);
  if (!questionHi) return null;
  const options = Array.isArray(raw.options)
    ? raw.options.map(text).filter((option): option is string => option !== null).slice(0, 4)
    : [];
  return raw.kind === "distributor" || raw.kind === "unavailable"
    ? { question_hi: questionHi, options, kind: raw.kind }
    : { question_hi: questionHi, options };
}

/** What the save check knows about the shop's distributors. */
export type DistributorCheck = {
  /** The distributor whose catalogue row this is. */
  of: (catalogueItemId: string) => string | undefined;
  /** The shop's distributors. */
  allowed: ReadonlySet<string>;
};

/**
 * Cleans lines sent by the phone before they are saved. Anything malformed is
 * dropped or reset; a catalogue id is kept only if it is in `knownIds` (the
 * shop's distributors' catalogues).
 *
 * The distributor: a matched line gets its catalogue row's, and an unmatched
 * one keeps the one it was given if that is one of the shop's. A line sent
 * with none keeps none: its distributor is still to be routed or asked (see
 * the save in lib/orders/store.ts), never taken from whichever row matched.
 */
export function sanitizeLines(
  input: unknown,
  knownIds: ReadonlySet<string>,
  distributors?: DistributorCheck,
): DraftLine[] | null {
  if (!Array.isArray(input) || input.length > MAX_ORDER_LINES) return null;
  const lines: DraftLine[] = [];

  for (const value of input) {
    if (typeof value !== "object" || value === null) return null;
    const raw = value as Record<string, unknown>;
    const item = text(raw.item);
    if (!item || !UNITS.includes(raw.unit as Unit)) return null;

    const quantity =
      typeof raw.quantity === "number" &&
      Number.isFinite(raw.quantity) &&
      raw.quantity > 0 &&
      raw.quantity <= MAX_QUANTITY
        ? raw.quantity
        : null;
    const catalogueId =
      typeof raw.catalogue_item_id === "string" && knownIds.has(raw.catalogue_item_id)
        ? raw.catalogue_item_id
        : null;
    const resolvedBy =
      raw.resolved_by === "auto" || raw.resolved_by === "voice" || raw.resolved_by === "tap"
        ? raw.resolved_by
        : null;

    let clarification = question(raw.clarification);
    // A line with no quantity cannot go on a PO: it always carries a question.
    if (quantity === null && !clarification) {
      clarification = { question_hi: `${item} कितने ${raw.unit}?`, options: [] };
    }
    // While "किससे मंगाएं?" is open, or still to come, the line has no
    // distributor yet, even if its catalogue row (the first distributor's)
    // says otherwise. Nor does a line no distributor can supply now.
    const given =
      typeof raw.distributor_id === "string" && distributors?.allowed.has(raw.distributor_id)
        ? raw.distributor_id
        : null;
    const distributorId =
      clarification?.kind !== undefined || raw.distributor_id === null
        ? null
        : ((catalogueId ? distributors?.of(catalogueId) : undefined) ?? given);

    lines.push({
      raw_phrase: text(raw.raw_phrase) ?? "",
      brand: text(raw.brand),
      item,
      variant: text(raw.variant),
      pack_size: text(raw.pack_size),
      quantity,
      unit: raw.unit as Unit,
      catalogue_item_id: catalogueId,
      confidence:
        typeof raw.confidence === "number" && Number.isFinite(raw.confidence)
          ? Math.min(1, Math.max(0, raw.confidence))
          : 0,
      clarification,
      resolved_by: clarification ? null : (resolvedBy ?? "auto"),
      distributor_id: distributorId,
    });
  }
  return lines;
}

/**
 * Applies one parsed utterance to the order: a correction replaces its target,
 * a line he asked to take off is dropped, and everything else is added at the end.
 * Routed lines (lib/orders/route.ts) bring their distributor with them.
 */
export function applyParsed(current: DraftLine[], parsed: ParsedOrder | RoutedOrder): DraftLine[] {
  const kept: (DraftLine | null)[] = [...current];
  const added: DraftLine[] = [];
  const corrected = new Set<number>();
  parsed.lines.forEach((line, index) => {
    const asked = parsed.clarifications.find((c) => c.line_index === index);
    const draft: DraftLine = {
      raw_phrase: line.raw_phrase,
      brand: line.brand,
      item: line.item,
      variant: line.variant,
      pack_size: line.pack_size,
      quantity: line.quantity,
      unit: line.unit,
      catalogue_item_id: line.catalogue_item_id,
      confidence: line.confidence,
      clarification: asked
        ? {
            question_hi: asked.question_hi,
            options: asked.options,
            ...(asked.kind ? { kind: asked.kind } : {}),
          }
        : null,
      resolved_by: asked ? null : "auto",
      distributor_id: (line as Partial<RoutedLine>).distributor_id ?? null,
    };
    const target = line.replaces_line_index;
    if (target !== null && target >= 0 && target < current.length) {
      kept[target] = draft;
      corrected.add(target);
    } else added.push(draft);
  });
  // Positions refer to the order as it was, so drop them before anything shifts.
  for (const index of parsed.removes_line_indexes ?? []) {
    if (index >= 0 && index < current.length && !corrected.has(index)) kept[index] = null;
  }
  return [...kept.filter((line): line is DraftLine => line !== null), ...added].slice(
    0,
    MAX_ORDER_LINES,
  );
}

export const money = (value: number): number => Math.round(value * 100) / 100;

/** What the conversion between units needs to know about a product. */
export type Packing = Pick<CatalogueInfo, "unit" | "case_size" | "box_size">;

/**
 * Selling units in one ordered unit: a carton holds case_size, a box box_size,
 * a dozen 12. Null when the size is not known: then the price is not known
 * either, and nothing is guessed. A product sold by the box is counted in
 * boxes, and a piece of it is a part of one.
 */
export function unitsPerOrderUnit(unit: Unit, packing: Packing): number | null {
  if (unit === packing.unit) return 1;
  if (unit === "carton") return packing.case_size;
  if (unit === "box") return packing.box_size ?? null;
  if (packing.unit === "box") {
    if (!packing.box_size) return null;
    return (unit === "dozen" ? 12 : 1) / packing.box_size;
  }
  return unit === "dozen" ? 12 : 1;
}

/**
 * The one price calculation, for lists, details, summaries and speech: a
 * quantity, times the selling units in its unit, times the agency's rate.
 */
export function priceOf(quantity: number | null, unitsPer: number | null, unitPrice: number | null): number | null {
  return quantity === null || unitsPer === null || unitPrice === null ? null : money(quantity * unitsPer * unitPrice);
}

/** The price and size a line has in today's catalogue. */
export function todaysPrice(
  line: Pick<DraftLine, "unit">,
  info: CatalogueInfo | undefined,
): { unit_price: number | null; units_per: number | null } {
  return info
    ? { unit_price: info.mrp, units_per: unitsPerOrderUnit(line.unit, info) }
    : { unit_price: null, units_per: null };
}

/** Estimated value of one line at the agency's rate today, or null if it cannot be priced. */
export function lineTotal(line: Pick<DraftLine, "unit" | "quantity">, info: CatalogueInfo | undefined): number | null {
  const { unit_price: price, units_per: per } = todaysPrice(line, info);
  return priceOf(line.quantity, per, price);
}

/** Adds up what is known; a line whose price is not known adds nothing. */
export const sumTotals = (totals: (number | null)[]): number =>
  money(totals.reduce<number>((sum, total) => sum + (total ?? 0), 0));

export function estimateTotal(
  lines: DraftLine[],
  catalogue: ReadonlyMap<string, CatalogueInfo>,
): number {
  return sumTotals(lines.map((line) => lineTotal(line, catalogue.get(line.catalogue_item_id ?? ""))));
}

type Comparable = Pick<DraftLine, "catalogue_item_id" | "item" | "pack_size" | "quantity" | "unit">;

/**
 * The product a line is for. Two distributors' rows for one product share a
 * product_key, so the same product compares as the same whoever stocks it.
 */
const lineKey = (line: Comparable, catalogue: ReadonlyMap<string, CatalogueInfo>) =>
  (line.catalogue_item_id ? catalogue.get(line.catalogue_item_id)?.product_key : null) ??
  line.catalogue_item_id ??
  `${line.item}|${line.pack_size ?? ""}`.toLowerCase();

/**
 * How a line compares with the same product on the previous order: pass that
 * distributor's last order, and a catalogue that covers both orders' rows.
 */
export function deltaVsLast(
  line: Comparable,
  lastOrder: Comparable[],
  catalogue: ReadonlyMap<string, CatalogueInfo>,
): Delta | null {
  if (line.quantity === null) return null;
  const key = lineKey(line, catalogue);
  const before = lastOrder.find((other) => lineKey(other, catalogue) === key);
  if (!before || before.quantity === null) return "new";
  const packing = catalogue.get(line.catalogue_item_id ?? "") ?? { case_size: null };
  const per = unitsPerOrderUnit(line.unit, packing);
  const perBefore = unitsPerOrderUnit(before.unit, packing);
  // Two different units of unknown size cannot be compared.
  if (line.unit !== before.unit && (per === null || perBefore === null)) return null;
  const now = line.quantity * (per ?? 1);
  const then = before.quantity * (perBefore ?? 1);
  if (now === then) return "same";
  return now > then ? "more" : "less";
}

// --- Answers to clarifications -------------------------------------------

const HINDI_NUMBERS: Record<string, number> = {
  एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5, छह: 6, छः: 6, सात: 7, आठ: 8, नौ: 9, दस: 10,
  ग्यारह: 11, बारह: 12, पंद्रह: 15, बीस: 20, पच्चीस: 25, छब्बीस: 26, तीस: 30, चालीस: 40, पचास: 50, सौ: 100,
};

/**
 * Reads a spoken answer to "how many?": "26", "26 piece", "छब्बीस".
 * Returns null if the answer names a product, because then it is a new order
 * line ("Maggi 2 carton") and not an answer; and null if it is a pack size
 * ("70 g", "1 kg"), because that answers "which pack?", not "how many?".
 */
export function quantityFromAnswer(answer: string): number | null {
  // Write number words as digits first, so "छब्बीस" is not taken for a product.
  const tokens = answer
    .toLowerCase()
    .split(/[\s,।]+|\.(?!\d)/)
    .filter(Boolean)
    .map((token) => (token in HINDI_NUMBERS ? String(HINDI_NUMBERS[token]) : token));
  if (tokens.some((token) => token in PACK_UNITS)) return null;
  if (splitPhrases(tokens.join(" ")).length > 0) return null;
  let found: number | null = null;
  for (const token of tokens) {
    const value = /^\d+(?:\.\d+)?$/.test(token) ? Number(token) : undefined;
    if (value === undefined) continue;
    if (found !== null) return null; // two numbers: not a plain answer
    found = value;
  }
  return found !== null && found > 0 && found <= MAX_QUANTITY ? found : null;
}

/** The product phrase a line was spoken as, for matching and for aliases. */
export function spokenPhrase(line: Pick<DraftLine, "raw_phrase" | "item">): string {
  return splitPhrases(line.raw_phrase)[0] ?? line.item.toLowerCase();
}

/**
 * Picks the one candidate an answer points to: it must score at least
 * `minScore` and lead the runner-up by `margin`. Otherwise the answer did not
 * settle it and the question stays open.
 */
export function pickUnique(
  candidates: CatalogueCandidate[],
  minScore = 0.6,
  margin = 0.08,
): CatalogueCandidate | null {
  const [top, second] = [...candidates].sort((a, b) => b.score - a.score);
  if (!top || top.score < minScore) return null;
  if (second && top.score - second.score < margin) return null;
  return top;
}

/** A spoken answer is only an answer if it is short. */
export function looksLikeAnswer(answer: string): boolean {
  const words = answer.trim().split(/\s+/).filter(Boolean);
  return words.length > 0 && words.length <= 4;
}
