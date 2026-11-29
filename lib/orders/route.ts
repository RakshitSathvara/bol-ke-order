import type {
  Clarification,
  Distributor,
  LineQuestion,
  ParsedOrder,
  RoutedOrder,
} from "@/domain/schema";

/**
 * Which distributor each line goes to, decided in code (Plan 03, step 3):
 * - a product only one of the shop's distributors stocks goes to that one;
 * - a product more than one stocks goes to whoever supplied it last;
 * - a product never ordered from any of them is asked about;
 * - a line not in any catalogue keeps its words and is asked about too.
 * A line that already has a distributor keeps it, so a correction never moves it.
 */

/** One distributor's catalogue row for a product. */
export type Offer = { distributor_id: string; catalogue_item_id: string };

export type Route =
  | { kind: "assigned"; distributor_id: string; catalogue_item_id: string | null }
  | { kind: "ask"; distributor_ids: string[] };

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
  const offers = input.offers.filter((offer) => shopDistributors.includes(offer.distributor_id));

  if (offers.length > 0) {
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

  // Not in any catalogue: the distributor is the shop's choice.
  if (current && shopDistributors.includes(current)) {
    return { kind: "assigned", distributor_id: current, catalogue_item_id: null };
  }
  if (shopDistributors.length === 1) {
    return { kind: "assigned", distributor_id: shopDistributors[0], catalogue_item_id: null };
  }
  return { kind: "ask", distributor_ids: [...shopDistributors] };
}

/** The tap answer that takes a line off, offered for an item no catalogue has. */
export const REMOVE_OPTION = "हटा दो";

const nameList = (names: string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(", ")} या ${names[names.length - 1]}` : (names[0] ?? "");

/**
 * "Maggi किससे मंगाएं: Sharma Traders या Gupta Agency?", with the names as tap
 * answers. An item that is in no catalogue says so, and can be taken off
 * instead: "Urad Dal अभी किसी catalogue में नहीं है। हटा दें, या Sharma
 * Traders या Gupta Agency से मंगाएं?", with "हटा दो" as the first answer.
 */
export function distributorQuestion(
  item: string,
  choices: Distributor[],
  inCatalogue: boolean,
): LineQuestion & { kind: "distributor" } {
  if (inCatalogue) {
    const names = choices.slice(0, 3).map((distributor) => distributor.name);
    return { question_hi: `${item} किससे मंगाएं: ${nameList(names)}?`, options: names, kind: "distributor" };
  }
  // Three answers at most: taking it off, and two distributors.
  const names = choices.slice(0, 2).map((distributor) => distributor.name);
  return {
    question_hi: `${item} अभी किसी catalogue में नहीं है। हटा दें, या ${nameList(names)} से मंगाएं?`,
    options: [REMOVE_OPTION, ...names],
    kind: "distributor",
  };
}

export type RouteContext = {
  /** The shop's distributors, in the shop's order. */
  distributors: Distributor[];
  /** Every row of this catalogue row's product among the shop's distributors. */
  offersFor: (catalogueItemId: string) => Offer[];
  /** Who last supplied this catalogue row's product. */
  lastSupplierFor: (catalogueItemId: string) => string | null;
  /** The distributor of each line already on the order, by position. */
  currentDistributors: (string | null)[];
};

/**
 * Routes every line of a parsed utterance. A line whose distributor has to be
 * asked gets the question, unless it already carries one: one question at a
 * time, and the distributor is asked once the product question is answered.
 */
export function routeParsed(parsed: ParsedOrder, context: RouteContext): RoutedOrder {
  const ids = context.distributors.map((distributor) => distributor.id);
  const asked = new Set(parsed.clarifications.map((clarification) => clarification.line_index));
  const added: Clarification[] = [];

  const lines = parsed.lines.map((line, index) => {
    const target = line.replaces_line_index;
    const current =
      target !== null && target >= 0 && target < context.currentDistributors.length
        ? context.currentDistributors[target]
        : null;
    const itemId = line.catalogue_item_id;
    const route = routeLine({
      offers: itemId ? context.offersFor(itemId) : [],
      shopDistributors: ids,
      lastSupplier: itemId ? context.lastSupplierFor(itemId) : null,
      current,
    });

    if (route.kind === "assigned") {
      return {
        ...line,
        catalogue_item_id: route.catalogue_item_id ?? itemId,
        distributor_id: route.distributor_id,
      };
    }
    if (!asked.has(index)) {
      const choices = context.distributors.filter((distributor) =>
        route.distributor_ids.includes(distributor.id),
      );
      added.push({ line_index: index, ...distributorQuestion(line.item, choices, itemId !== null) });
      asked.add(index);
    }
    return { ...line, distributor_id: null };
  });

  return { ...parsed, lines, clarifications: [...parsed.clarifications, ...added] };
}
