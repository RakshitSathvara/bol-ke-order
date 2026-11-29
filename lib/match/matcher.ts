import type { SupabaseClient } from "@supabase/supabase-js";
import type { ParsedOrder } from "@/domain/schema";
import type { CatalogueCandidate } from "@/lib/adapters/parseOrder";
import { pickUnique } from "@/lib/orders/compute";
import { splitPhrases } from "./phrases";

/** Top catalogue candidates for one product phrase. */
export type MatchFn = (phrase: string) => Promise<CatalogueCandidate[]>;

export const MATCH_LIMIT = 5;

/** A row from match_catalogue_many: one distributor's catalogue row. */
export type MatchRow = {
  catalogue_item_id: string;
  label: string;
  score: number;
  item_distributor_id: string;
  item_product_key: string | null;
};

/**
 * One candidate per product. Two distributors' rows for the same product
 * share a product key and come back as one candidate: the better score, and
 * on a tie the row of the distributor listed first. Which distributor gets
 * the line is decided afterwards, in code (lib/orders/route.ts).
 */
export function oneRowPerProduct(rows: MatchRow[], distributorIds: string[]): CatalogueCandidate[] {
  const rank = (id: string) => {
    const at = distributorIds.indexOf(id);
    return at === -1 ? distributorIds.length : at;
  };
  // Stable: rows with the same score and distributor keep the database's order.
  const sorted = [...rows].sort(
    (a, b) => b.score - a.score || rank(a.item_distributor_id) - rank(b.item_distributor_id),
  );
  const seen = new Set<string>();
  const candidates: CatalogueCandidate[] = [];
  for (const row of sorted) {
    const key = row.item_product_key ?? row.catalogue_item_id;
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push({
      catalogue_item_id: row.catalogue_item_id,
      label: row.label,
      score: Math.round(row.score * 100) / 100,
    });
  }
  return candidates;
}

/**
 * Calls the match_catalogue_many SQL function over the shop's distributors'
 * catalogues. With a shop, that shop's own words for products count as well as
 * the names that came with the catalogue; without one, only the catalogue's do.
 */
export function supabaseMatchFn(
  client: SupabaseClient,
  distributorIds: string | string[],
  shopId: string | null = null,
): MatchFn {
  const ids = Array.isArray(distributorIds) ? distributorIds : [distributorIds];
  return async (phrase) => {
    const { data, error } = await client.rpc("match_catalogue_many", {
      p_distributor_ids: ids,
      p_phrase: phrase,
      p_shop_id: shopId,
      // A product two distributors stock comes back twice; ask for enough rows.
      p_limit: MATCH_LIMIT * Math.max(ids.length, 1),
    });
    if (error) throw new Error(`match_catalogue_many failed: ${error.code ?? "unknown"}`);
    return oneRowPerProduct(data as MatchRow[], ids).slice(0, MATCH_LIMIT);
  };
}

export type CandidateSet = {
  /** Phrase -> its candidates. Phrases with none are left out. */
  candidates: Record<string, CatalogueCandidate[]>;
  /** Every id offered, for checking what the model returns. */
  candidateIds: Set<string>;
};

/** Splits a transcript into phrases and looks each one up. */
export async function buildCandidates(
  transcript: string,
  match: MatchFn,
): Promise<CandidateSet> {
  const phrases = splitPhrases(transcript);
  const results = await Promise.all(phrases.map((phrase) => match(phrase)));

  const candidates: Record<string, CatalogueCandidate[]> = {};
  const candidateIds = new Set<string>();
  phrases.forEach((phrase, index) => {
    if (results[index].length === 0) return;
    candidates[phrase] = results[index];
    for (const candidate of results[index]) candidateIds.add(candidate.catalogue_item_id);
  });
  return { candidates, candidateIds };
}

/**
 * Below this, the closest catalogue row shares no more than a word with the
 * name: "उड़द दाल" comes closest to Chana Dal and Toor Dal at 0.33, through
 * "दाल". A product that is in a catalogue scores 0.75 or more by its name.
 */
export const KNOWN_PRODUCT_SCORE = 0.5;

/**
 * The lines the model left without a catalogue item and asked about, whose
 * product no catalogue has anything close to. Asked "उड़द दाल catalogue में
 * नहीं मिली, फिर से बोलिए", the shopkeeper has no answer that would help, so
 * routing treats them as not available. A lookup that fails counts as found,
 * so a line is never dropped for a database hiccup.
 */
export async function askedButInNoCatalogue(parsed: ParsedOrder, match: MatchFn): Promise<Set<number>> {
  const asked = new Set(parsed.clarifications.map((clarification) => clarification.line_index));
  const unknown = new Set<number>();
  await Promise.all(
    parsed.lines.map(async (line, index) => {
      if (line.catalogue_item_id !== null || !asked.has(index)) return;
      const name = line.item.trim().toLowerCase();
      if (name === "") return;
      try {
        const candidates = await match(name);
        if (!candidates.some((candidate) => candidate.score >= KNOWN_PRODUCT_SCORE)) unknown.add(index);
      } catch {
        // Not known either way: the question stays.
      }
    }),
  );
  return unknown;
}

/**
 * A second look for lines the model understood but left without a catalogue
 * item. That happens when the words he just said did not name the product,
 * for example "250 g वाला" in answer to "which pack?": the model fills in the
 * product from the line it replaces, but no candidate was offered for it.
 *
 * The product and pack the model wrote are matched again as one phrase, in
 * code. Only a single clear winner is taken, and never for a line that
 * carries a question, so an honest "which one?" is not papered over. If the
 * lookup fails, the line simply stays unmatched.
 */
export async function matchUnresolved(parsed: ParsedOrder, match: MatchFn): Promise<ParsedOrder> {
  const asked = new Set(parsed.clarifications.map((clarification) => clarification.line_index));
  const lines = await Promise.all(
    parsed.lines.map(async (line, index) => {
      if (line.catalogue_item_id !== null || asked.has(index)) return line;
      const phrase = [line.item, line.variant, line.pack_size].filter(Boolean).join(" ").toLowerCase();
      if (phrase === "") return line;
      try {
        const winner = pickUnique(await match(phrase));
        return winner ? { ...line, catalogue_item_id: winner.catalogue_item_id } : line;
      } catch {
        return line;
      }
    }),
  );
  return { ...parsed, lines };
}
