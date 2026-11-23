import type { SupabaseClient } from "@supabase/supabase-js";
import type { ParsedOrder } from "@/domain/schema";
import type { CatalogueCandidate } from "@/lib/adapters/parseOrder";
import { pickUnique } from "@/lib/orders/compute";
import { splitPhrases } from "./phrases";

/** Top catalogue candidates for one product phrase. */
export type MatchFn = (phrase: string) => Promise<CatalogueCandidate[]>;

export const MATCH_LIMIT = 5;

/**
 * Calls the match_catalogue SQL function for one distributor's catalogue.
 * With a shop, that shop's own words for products count as well as the names
 * that came with the catalogue; without one, only the catalogue's names do.
 */
export function supabaseMatchFn(
  client: SupabaseClient,
  distributorId: string,
  shopId: string | null = null,
): MatchFn {
  return async (phrase) => {
    const { data, error } = await client.rpc("match_catalogue", {
      p_distributor_id: distributorId,
      p_phrase: phrase,
      p_shop_id: shopId,
      p_limit: MATCH_LIMIT,
    });
    if (error) throw new Error(`match_catalogue failed: ${error.code ?? "unknown"}`);
    return (data as { catalogue_item_id: string; label: string; score: number }[]).map(
      (row) => ({
        catalogue_item_id: row.catalogue_item_id,
        label: row.label,
        score: Math.round(row.score * 100) / 100,
      }),
    );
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
