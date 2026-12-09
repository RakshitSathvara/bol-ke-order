/**
 * The groups the two pickers show products in (Plan 04, steps 8 and 9), in
 * the order a kirana's shelves usually run. domain/catalogue.csv gives each
 * product one of these; a row typed by hand may have none, and is shown last.
 */
export const CATEGORIES = [
  "Atta & dal",
  "Oil & ghee",
  "Salt & spices",
  "Tea & coffee",
  "Dairy",
  "Biscuits & bread",
  "Snacks & namkeen",
  "Noodles & sauces",
  "Chocolates & sweets",
  "Cold drinks & water",
  "Honey & chyawanprash",
  "Soap & personal care",
  "Detergent & cleaning",
  "Household & pooja",
] as const;

export type Category = (typeof CATEGORIES)[number];

/** Where a category sorts: the list's order, anything else after it. */
export function categoryRank(category: string | null): number {
  const index = CATEGORIES.indexOf(category as Category);
  return index === -1 ? CATEGORIES.length : index;
}
