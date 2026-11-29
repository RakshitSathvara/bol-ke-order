import "server-only";
import { buildKeyterms, type NamedItem } from "@/domain/keyterms";
import { db } from "@/lib/db";

/**
 * What speech-to-text is told about a shop before it hears a clip:
 * - the names to listen for, from its distributor's catalogue (ranked in
 *   domain/keyterms.ts);
 * - the language the shop orders in. Left to guess, the vendor wrote some
 *   short clips in Punjabi script and called one Gujarati.
 *
 * Every clip needs both and they change rarely, so they are kept in memory for
 * ten minutes per shop. A new catalogue item is heard within that time.
 */
export type HearingHints = { keyterms: string[]; languageCode: string | null };

const TTL_MS = 10 * 60 * 1000;
const cache = new Map<string, { hints: HearingHints; expires: number }>();
const NONE: HearingHints = { keyterms: [], languageCode: null };

/** Never throws: a clip heard without hints is better than a clip not heard. */
export async function hearingHintsFor(scope: {
  shopId: string;
  /** The shop's distributors: their catalogues give the names to listen for. */
  distributors: { id: string }[];
}): Promise<HearingHints> {
  const now = Date.now();
  const kept = cache.get(scope.shopId);
  if (kept && kept.expires > now) return kept.hints;

  try {
    const [catalogue, ordered, shop] = await Promise.all([
      db()
        .from("catalogue_items")
        .select("id, brand, name")
        .in("distributor_id", scope.distributors.map((distributor) => distributor.id))
        .order("brand")
        .order("name"),
      // What this shop has put on its orders, to rank its own names first.
      db()
        .from("order_lines")
        .select("catalogue_item_id, orders!inner(shop_id)")
        .eq("orders.shop_id", scope.shopId)
        .not("catalogue_item_id", "is", null)
        .limit(1000),
      db().from("shops").select("language_code").eq("id", scope.shopId).maybeSingle(),
    ]);
    if (catalogue.error) throw new Error(catalogue.error.code);

    const timesOrdered = new Map<string, number>();
    // The order history only ranks the names; without it the hints still work.
    for (const row of (ordered.data ?? []) as { catalogue_item_id: string }[]) {
      timesOrdered.set(row.catalogue_item_id, (timesOrdered.get(row.catalogue_item_id) ?? 0) + 1);
    }

    const hints: HearingHints = {
      keyterms: buildKeyterms(catalogue.data as NamedItem[], timesOrdered),
      languageCode: (shop.data as { language_code: string } | null)?.language_code ?? null,
    };
    cache.set(scope.shopId, { hints, expires: now + TTL_MS });
    return hints;
  } catch {
    console.error("stt: hints lookup failed");
    return kept?.hints ?? NONE;
  }
}
