import { packOf, samePack } from "@/lib/match/phrases";

/**
 * Something like an item that is finished: the same product in another pack, or
 * the same kind from another brand. Pure, so it is unit-tested. Compared by the
 * words of the names, so "Amul Butter 500 g" is found for "Amul Butter 100 g".
 */

type Named = { id: string; label: string; brand: string | null };

// Words that say nothing about what kind of thing it is.
const PLAIN = new Set(["classic", "original", "total", "premium", "gold", "powder", "pack", "fresh", "new", "instant", "g", "kg", "ml", "litre", "piece", "pieces"]);

const wordsOf = (item: Pick<Named, "label" | "brand">): string[] => {
  const brand = new Set((item.brand ?? "").toLowerCase().split(/\s+/));
  return [...new Set(item.label.toLowerCase().split(/[^\p{L}\p{M}]+/u))].filter(
    (word) => word.length > 2 && !PLAIN.has(word) && !brand.has(word),
  );
};

export function similarTo<Item extends Named>(finished: Named, inStock: Item[]): Item | null {
  const wanted = wordsOf(finished);
  const pack = packOf(finished.label);
  let best: { item: Item; score: number } | null = null;
  for (const item of inStock) {
    if (item.id === finished.id) continue;
    const words = wordsOf(item);
    const shared = wanted.filter((word) => words.includes(word)).length;
    const sameBrand = !!item.brand && item.brand === finished.brand;
    // A brand alone is no likeness: Amul makes both butter and milk.
    if (shared === 0) continue;
    const score = shared / Math.max(wanted.length, words.length) + (sameBrand ? 0.5 : 0) + (pack && samePack(packOf(item.label), pack) ? 0.25 : 0);
    if (!best || score > best.score) best = { item, score };
  }
  return best?.item ?? null;
}
