/**
 * What sells more in some months than in others. Only goods whose season is
 * plain to see; festivals are left out on purpose. The numbers are estimates
 * (1 is an ordinary month) and the shop confirms what comes of them. Once the
 * shop has a year of its own orders, those are used instead (lib/drafts/compute.ts).
 */

export type SeasonGroup = "ice_cream" | "cold_drinks";

//                          Jan  Feb  Mar  Apr  May  Jun  Jul  Aug  Sep  Oct  Nov  Dec
const MONTHS: Record<SeasonGroup, number[]> = {
  ice_cream: /*         */ [0.5, 1.1, 1.5, 1.9, 2.1, 1.7, 1.1, 0.9, 0.9, 0.8, 0.6, 0.5],
  cold_drinks: /*       */ [0.6, 1.1, 1.4, 1.8, 2.0, 1.6, 1.1, 1.0, 1.0, 0.9, 0.7, 0.6],
};

const ICE_CREAM = /\b(ice cream|chocobar|kulfi|cornetto|magnum|candy stick)\b/i;
const COLD_DRINK =
  /\b(thums up|coca-cola|coke|sprite|pepsi|fanta|limca|mirinda|7up|maaza|frooti|slice|appy|cold drink|soda)\b/i;

export function seasonGroupOf(label: string): SeasonGroup | null {
  if (ICE_CREAM.test(label)) return "ice_cream";
  return COLD_DRINK.test(label) ? "cold_drinks" : null;
}

/** How a month compares with an ordinary one. `month` is any day in it, yyyy-mm-dd. */
export const seasonFactor = (group: SeasonGroup, month: string): number =>
  MONTHS[group][Number(month.slice(5, 7)) - 1];

/** Goods bought little and often, because they do not keep. */
export const isFresh = (label: string): boolean =>
  /\b(milk|dahi|curd|paneer|bread|lassi|chaas)\b/i.test(label) && !/\b(cadbury|dairy milk (silk|shots)|powder)\b/i.test(label);
