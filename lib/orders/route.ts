import type {
  Clarification,
  Distributor,
  LineQuestion,
  OrderLine,
  ParsedOrder,
  RoutedLine,
  RoutedOrder,
} from "@/domain/schema";

/**
 * Which distributor each line goes to, decided in code (Plan 03, step 3):
 * - a product only one of the shop's distributors has in stock goes to that one;
 * - a product more than one has in stock goes to whoever supplied it last;
 * - a product never ordered from any of them is asked about;
 * - a product none of them can supply now, because no catalogue has it or
 *   every distributor that has it is out of stock, is not available: it is
 *   left off the order and the shop is told.
 * A line that already has a distributor keeps it while that one has the
 * product in stock, so a correction never moves it.
 */

/** One distributor's catalogue row for a product, and whether it is in stock now. */
export type Offer = { distributor_id: string; catalogue_item_id: string; in_stock: boolean };

export type Route =
  | { kind: "assigned"; distributor_id: string; catalogue_item_id: string }
  | { kind: "ask"; distributor_ids: string[] }
  | { kind: "unavailable" };

export function routeLine(input: {
  /** The rows of the line's product in the shop's distributors' catalogues; empty when unmatched. */
  offers: Offer[];
  /** The shop's distributors, in the shop's order. */
  shopDistributors: string[];
  /** Who supplied this product most recently, if anyone ever did. */
  lastSupplier: string | null;
  /** The distributor the line already has. */
  current: string | null;
}): Route {
  const { shopDistributors, lastSupplier, current } = input;
  // What the shop's own distributors can supply now.
  const offers = input.offers.filter(
    (offer) => offer.in_stock && shopDistributors.includes(offer.distributor_id),
  );
  if (offers.length === 0) return { kind: "unavailable" };

  const offeredBy = (id: string | null) =>
    id ? offers.find((offer) => offer.distributor_id === id) : undefined;
  const chosen =
    offeredBy(current) ?? offeredBy(lastSupplier) ?? (offers.length === 1 ? offers[0] : undefined);
  if (chosen) {
    return {
      kind: "assigned",
      distributor_id: chosen.distributor_id,
      catalogue_item_id: chosen.catalogue_item_id,
    };
  }
  return {
    kind: "ask",
    distributor_ids: shopDistributors.filter((id) => offers.some((offer) => offer.distributor_id === id)),
  };
}

/** The tap answer that takes a line off. */
export const REMOVE_OPTION = "हटा दो";

const nameList = (names: string[], joiner: string) =>
  names.length > 1 ? `${names.slice(0, -1).join(", ")} ${joiner} ${names[names.length - 1]}` : (names[0] ?? "");

/** "Maggi किससे मंगाएं: Sharma Traders या Gupta Agency?", with the names as tap answers. */
export function distributorQuestion(
  item: string,
  choices: Distributor[],
): LineQuestion & { kind: "distributor" } {
  const names = choices.slice(0, 3).map((distributor) => distributor.name);
  return { question_hi: `${item} किससे मंगाएं: ${nameList(names, "या")}?`, options: names, kind: "distributor" };
}

/** A line's name in the shop's own words, for one not tied to a catalogue row. */
export const itemName = (line: Pick<OrderLine, "item" | "variant" | "pack_size">): string =>
  [line.item, line.variant, line.pack_size].filter(Boolean).join(" ");

/**
 * Asked about a line already on the order that no distributor can supply any
 * more, such as one marked out of stock since it was added: "Maggi अभी
 * available नहीं है। हटा दें?", answered by "हटा दो" or "हाँ". A new line like
 * it is never added.
 */
export function unavailableQuestion(item: string): LineQuestion & { kind: "unavailable" } {
  return {
    question_hi: `${item} अभी available नहीं है। हटा दें?`,
    options: [REMOVE_OPTION],
    kind: "unavailable",
  };
}

/** What the app says about lines it left off: "Urad Dal और Kurkure अभी available नहीं हैं।" */
export function unavailableSpeech(names: string[]): string {
  return `${nameList(names, "और")} अभी available नहीं ${names.length > 1 ? "हैं" : "है"}।`;
}

export type RouteContext = {
  /** The shop's distributors, in the shop's order. */
  distributors: Distributor[];
  /** Every row of this catalogue row's product among the shop's distributors. */
  offersFor: (catalogueItemId: string) => Offer[];
  /** Who last supplied this catalogue row's product. */
  lastSupplierFor: (catalogueItemId: string) => string | null;
  /** The catalogue's name for a row, used when telling the shop it is not available. */
  labelFor?: (catalogueItemId: string) => string | null;
  /** Lines asked about that no catalogue has anything close to (lib/match/matcher.ts). */
  inNoCatalogue?: ReadonlySet<number>;
  /** The distributor of each line already on the order, by position. */
  currentDistributors: (string | null)[];
};

/**
 * Routes every line of a parsed utterance. A line whose distributor has to be
 * asked gets the question, unless it already carries one: one question at a
 * time, and the distributor is asked once the product question is answered.
 * A line no distributor can supply now is left off and named in
 * `unavailable`, unless it is still waiting on an answer about which product
 * it is. A question about a product that no catalogue has anything like
 * cannot be answered, so such a line is left off too.
 */
export function routeParsed(parsed: ParsedOrder, context: RouteContext): RoutedOrder {
  const ids = context.distributors.map((distributor) => distributor.id);
  const asked = new Set(parsed.clarifications.map((clarification) => clarification.line_index));
  const added: Clarification[] = [];
  const unavailable: string[] = [];
  const lines: RoutedLine[] = [];
  // Where each kept line ends up, so every question still points at its line.
  const position = new Map<number, number>();

  parsed.lines.forEach((line, index) => {
    const keep = (routed: RoutedLine) => {
      position.set(index, lines.length);
      lines.push(routed);
    };
    const itemId = line.catalogue_item_id;
    // Not tied to a product yet, and asked about: his answer comes first.
    if (itemId === null && asked.has(index) && !context.inNoCatalogue?.has(index)) {
      keep({ ...line, distributor_id: null });
      return;
    }
    const target = line.replaces_line_index;
    const current =
      target !== null && target >= 0 && target < context.currentDistributors.length
        ? context.currentDistributors[target]
        : null;
    const route = routeLine({
      offers: itemId ? context.offersFor(itemId) : [],
      shopDistributors: ids,
      lastSupplier: itemId ? context.lastSupplierFor(itemId) : null,
      current,
    });

    if (route.kind === "unavailable") {
      const name = (itemId ? context.labelFor?.(itemId) : null) ?? itemName(line);
      if (!unavailable.includes(name)) unavailable.push(name);
      return;
    }
    if (route.kind === "assigned") {
      keep({ ...line, catalogue_item_id: route.catalogue_item_id, distributor_id: route.distributor_id });
      return;
    }
    if (!asked.has(index)) {
      const choices = context.distributors.filter((distributor) =>
        route.distributor_ids.includes(distributor.id),
      );
      added.push({ line_index: index, ...distributorQuestion(line.item, choices) });
      asked.add(index);
    }
    keep({ ...line, distributor_id: null });
  });

  const clarifications = [...parsed.clarifications, ...added].flatMap((clarification) => {
    const at = position.get(clarification.line_index);
    return at === undefined ? [] : [{ ...clarification, line_index: at }];
  });
  return { ...parsed, lines, clarifications, unavailable };
}
