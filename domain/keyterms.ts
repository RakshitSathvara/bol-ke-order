/**
 * The names speech-to-text is told to listen for.
 *
 * Sarvam takes up to 50 "key terms" with each clip and leans towards them when
 * a word is unclear. Without them it wrote "Parle-G" as "Sparle जी" and as
 * "बांदे जी" on real clips from the shop; with them both came out right, and
 * clips that were already right did not change (checked on 23 Nov 2026).
 *
 * A catalogue has more names than 50, so they are ranked: what this shop
 * orders comes first, then the names that cover the most items.
 */
export const MAX_KEYTERMS = 50;

/** Unbranded staples (sugar, rice, dal) are asked for in Hindi and need no hint. */
const UNBRANDED = new Set(["loose"]);

/** Words that say what a product is, not what it is called. A name stops before them. */
const GENERIC = new Set(["tea", "coffee", "noodles", "ketchup", "cream", "talc", "tomato"]);

export type NamedItem = { id: string; brand: string | null; name: string };

/**
 * The one name a product is asked for by. "Britannia Good Day" is asked for as
 * Britannia's, so its brand is the hint; "Parle-G", "Maggi 2-Minute Noodles"
 * and "Red Label Tea" are known by their own names, so the hint is the name up
 * to the first number or describing word: "Parle-G", "Maggi", "Red Label".
 */
export function keytermFor(brand: string | null, name: string): string | null {
  const ownBrand = (brand ?? "").trim();
  if (UNBRANDED.has(ownBrand.toLowerCase())) return null;

  const lower = name.trim().toLowerCase();
  const brandLower = ownBrand.toLowerCase();
  const startsWithBrand =
    brandLower !== "" &&
    (lower === brandLower || lower.startsWith(`${brandLower} `) || lower.startsWith(`${brandLower}'s `));
  if (startsWithBrand) return ownBrand;

  const head: string[] = [];
  for (const word of name.trim().split(/\s+/)) {
    if (/\d/.test(word) || GENERIC.has(word.toLowerCase())) break;
    head.push(word);
  }
  const term = head.slice(0, 3).join(" ");
  return term !== "" ? term : ownBrand || null;
}

/**
 * Up to 50 hints for one shop. `timesOrdered` counts how often the shop has
 * ordered each catalogue item; those names come first, because they are the
 * ones it will say again. The rest follow by how many items share the name.
 */
export function buildKeyterms(
  items: NamedItem[],
  timesOrdered: ReadonlyMap<string, number> = new Map(),
): string[] {
  type Entry = { term: string; ordered: number; items: number; first: number };
  const byTerm = new Map<string, Entry>();
  items.forEach((item, index) => {
    const term = keytermFor(item.brand, item.name);
    if (!term) return;
    const key = term.toLowerCase();
    const entry = byTerm.get(key) ?? { term, ordered: 0, items: 0, first: index };
    entry.items += 1;
    entry.ordered += timesOrdered.get(item.id) ?? 0;
    byTerm.set(key, entry);
  });
  return [...byTerm.values()]
    .sort((a, b) => b.ordered - a.ordered || b.items - a.items || a.first - b.first)
    .slice(0, MAX_KEYTERMS)
    .map((entry) => entry.term);
}
