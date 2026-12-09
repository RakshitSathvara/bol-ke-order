import "server-only";
import { buildKeyterms, type NamedItem } from "@/domain/keyterms";
import { db } from "@/lib/db";
import {
  SPOKEN_LANGUAGES,
  fallbackLanguage,
  isSpokenLanguage,
  type ShopLanguages,
  type SpokenLanguage,
} from "./language";

/**
 * What speech-to-text is told about a shop before it hears a clip: the names
 * to listen for, from its distributors' catalogues (ranked in
 * domain/keyterms.ts).
 *
 * Every clip needs them and they change rarely, so they are kept in memory for
 * ten minutes per shop. A new catalogue item is heard within that time.
 *
 * A new shop has ordered nothing, so the groceries it picked at setup (Plan
 * 04, step 9) each count as ordered once: their names come first.
 */
export type HearingHints = { keyterms: string[] };

const TTL_MS = 10 * 60 * 1000;
const cache = new Map<string, { hints: HearingHints; expires: number }>();
const NONE: HearingHints = { keyterms: [] };

/** Forget a shop's hints after its picks change, so the next clip uses the new ones. */
export function forgetHints(shopId: string): void {
  cache.delete(shopId);
}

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
    const [catalogue, ordered, picked] = await Promise.all([
      db()
        .from("catalogue_items")
        .select("id, brand, name, product_key")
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
      // What it picked at setup, counted as ordered once each.
      db().from("shop_picks").select("product_key").eq("shop_id", scope.shopId),
    ]);
    if (catalogue.error) throw new Error(catalogue.error.code);

    const timesOrdered = new Map<string, number>();
    // The order history and the picks only rank the names; without them the hints still work.
    for (const row of (ordered.data ?? []) as { catalogue_item_id: string }[]) {
      timesOrdered.set(row.catalogue_item_id, (timesOrdered.get(row.catalogue_item_id) ?? 0) + 1);
    }
    const picks = new Set(((picked.data ?? []) as { product_key: string }[]).map((row) => row.product_key));
    for (const item of catalogue.data as { id: string; product_key: string | null }[]) {
      if (item.product_key && picks.has(item.product_key)) {
        timesOrdered.set(item.id, (timesOrdered.get(item.id) ?? 0) + 1);
      }
    }

    const hints: HearingHints = { keyterms: buildKeyterms(catalogue.data as NamedItem[], timesOrdered) };
    cache.set(scope.shopId, { hints, expires: now + TTL_MS });
    return hints;
  } catch {
    console.error("stt: hints lookup failed");
    return kept?.hints ?? NONE;
  }
}

/** Every language, Hindi to fall back on: how clips were heard before a shop chose. */
const ANY_LANGUAGE: ShopLanguages = { languages: SPOKEN_LANGUAGES, fallback: "hi-IN" };

/**
 * The languages this shop's clips may be heard in, and the one a doubtful clip
 * is heard again in (lib/stt/language.ts). Read for every clip, not kept: the
 * last language changes as he speaks, and a change on the Shop screen counts
 * at once. Never throws.
 */
export async function languagesFor(shopId: string): Promise<ShopLanguages> {
  try {
    const [shop, last] = await Promise.all([
      db().from("shops").select("languages, language_code").eq("id", shopId).maybeSingle(),
      // The newest clip of this shop heard in one of the app's languages.
      db()
        .from("utterances")
        .select("language_code, orders!inner(shop_id)")
        .eq("orders.shop_id", shopId)
        .in("language_code", [...SPOKEN_LANGUAGES])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    if (shop.error || !shop.data) throw new Error(shop.error?.code ?? "no shop");
    const row = shop.data as { languages: unknown; language_code: unknown };
    const languages: SpokenLanguage[] = Array.isArray(row.languages) ? row.languages.filter(isSpokenLanguage) : [];
    if (languages.length === 0) return ANY_LANGUAGE;
    const start = isSpokenLanguage(row.language_code) && languages.includes(row.language_code) ? row.language_code : languages[0];
    // Without the last clip, the starting language is the fallback.
    const lastCode = last.error ? null : ((last.data as { language_code: string } | null)?.language_code ?? null);
    return { languages, fallback: fallbackLanguage(lastCode, { languages, start }) };
  } catch {
    console.error("stt: languages lookup failed");
    return ANY_LANGUAGE;
  }
}
