import type { Unit } from "@/domain/schema";
import { isFresh, seasonFactor, seasonGroupOf, type SeasonGroup } from "@/domain/season";
import { monthOf, weekdayOf } from "@/lib/dates";

/**
 * The Manager's sums: what a shop will probably need this month, from what it
 * ordered and sold before. Pure, so it is unit-tested. The same months always
 * give the same draft, with no AI in it; each line says why.
 */

/** One line of a past order that counts: accepted quantities, in selling units too. */
export type HistoryLine = {
  order_id: string;
  /** yyyy-mm-dd, when it was sent. */
  day: string;
  distributor_id: string;
  catalogue_item_id: string;
  /** The product, whoever supplied it. */
  key: string;
  unit: Unit;
  quantity: number;
  /** Selling units in one of `unit`. */
  units_per: number;
};

/** A sentence looked up in the screen's language, with its numbers. */
export type Reason = { text: string; values: Record<string, string | number> };

export type DraftLineInput = {
  catalogue_item_id: string;
  unit: Unit;
  last_quantity: number;
  suggested: number;
  selected: boolean;
  per_order: number | null;
  reasons: Reason[];
};

export type Pattern = {
  /** Orders in an ordinary month. */
  per_month: number;
  /** The days it usually orders on; 0 is Sunday. */
  weekdays: number[];
};

export type PlanInput = {
  /** The first day of the month to plan. */
  month: string;
  history: HistoryLine[];
  labelOf: (key: string) => string;
  /** Sold to customers in a whole month, in selling units; null when the shop has no sales for that month. */
  soldIn?: (key: string, month: string) => number | null;
  /** In the shop now, in selling units; null when the shop does not count it. */
  inShop?: (key: string) => number | null;
  /** Ordered and not arrived yet, in selling units. */
  onTheWay?: (key: string) => number;
  /** Already ordered in the month being planned, in selling units. */
  orderedAlready?: (key: string) => number;
};

export const WEIGHTS = [3, 2, 1];

const round = (value: number, places = 2) => Math.round(value * 10 ** places) / 10 ** places;
const monthNumber = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7));
const monthsBetween = (from: string, to: string) => monthNumber(to) - monthNumber(from);

/** The last months, most recent first: the later ones count more. */
export function weightedAverage(values: number[]): number {
  const used = values.slice(0, WEIGHTS.length);
  const weight = used.reduce((sum, _, index) => sum + WEIGHTS[index], 0);
  return weight === 0 ? 0 : used.reduce((sum, value, index) => sum + value * WEIGHTS[index], 0) / weight;
}

export function planMonth(input: PlanInput): Map<string, { pattern: Pattern; lines: DraftLineInput[] }> {
  const { month } = input;
  const past = input.history.filter((line) => line.day < month && line.quantity > 0);
  const plans = new Map<string, { pattern: Pattern; lines: DraftLineInput[] }>();
  if (past.length === 0) return plans;

  const firstMonth = monthOf(past.reduce((first, line) => (line.day < first ? line.day : first), month));
  const shopMonths = Math.min(WEIGHTS.length, monthsBetween(firstMonth, month));
  const recent = Array.from({ length: WEIGHTS.length }, (_, back) => monthOf(month, -1 - back));

  const byKey = new Map<string, HistoryLine[]>();
  for (const line of past) byKey.set(line.key, [...(byKey.get(line.key) ?? []), line]);
  const unitsIn = (lines: HistoryLine[], which: string) =>
    lines.filter((line) => monthOf(line.day) === which).reduce((sum, line) => sum + line.quantity * line.units_per, 0);

  const factor = seasonFactors(input, past, firstMonth);

  for (const [key, lines] of byKey) {
    const label = input.labelOf(key);
    const group = seasonGroupOf(label);
    const started = monthOf(lines.reduce((first, line) => (line.day < first ? line.day : first), month));
    const count = Math.min(WEIGHTS.length, monthsBetween(started, month));
    const ordered = recent.slice(0, count).map((which) => unitsIn(lines, which));
    const boughtIn = ordered.filter((units) => units > 0).length;

    // A season product not bought lately comes back when its season does.
    let returning = false;
    let values = ordered;
    let months = recent.slice(0, count);
    if (boughtIn === 0) {
      const lastMonth = monthOf(lines.reduce((last, line) => (line.day > last ? line.day : last), ""));
      if (!group || factor(group, month) < 1.1 || monthsBetween(lastMonth, month) > 12) continue;
      returning = true;
      values = [unitsIn(lines, lastMonth)];
      months = [lastMonth];
    }

    // What customers bought says more than what the shop ordered.
    const sold = returning ? [] : months.map((which) => input.soldIn?.(key, which) ?? null);
    const soldMonths = sold.findIndex((units) => units === null);
    const fromSales = (soldMonths === -1 ? sold : sold.slice(0, soldMonths)) as number[];
    const useSales = fromSales.length > 0 && fromSales.some((units) => units > 0);
    if (useSales) {
      values = fromSales;
      months = months.slice(0, fromSales.length);
    }

    const reasons: Reason[] = [];
    let expected = weightedAverage(values);
    if (useSales) reasons.push({ text: "From what customers bought in the last {count} months", values: { count: values.length } });
    else if (returning) reasons.push({ text: "Bought last season", values: {} });
    else if (count === 1) reasons.push({ text: "Same as last month", values: {} });
    else reasons.push({ text: "Average of the last {count} months; recent months count more", values: { count } });

    if (group) {
      const ordinary = weightedAverage(values.map((value, index) => value / factor(group, months[index])));
      const seasonal = ordinary * factor(group, month);
      if (seasonal > expected * 1.1) reasons.push({ text: "More, because its season is coming. An estimate: please check", values: {} });
      else if (seasonal < expected * 0.9) reasons.push({ text: "Less, because its season is over. An estimate: please check", values: {} });
      expected = seasonal;
    }

    // Whom it is usually bought from, and how it is usually ordered there.
    const considered = returning ? lines : lines.filter((line) => line.day >= recent[count - 1]);
    const usual = usualAgency(considered, month);
    const from = considered.filter((line) => line.distributor_id === usual).sort((a, b) => (a.day < b.day ? 1 : -1));
    const { unit, units_per, catalogue_item_id } = from[0];
    const inUnit = (units: number) => units / units_per;

    const fresh = isFresh(label);
    const oneOff = !returning && shopMonths >= WEIGHTS.length && recent.filter((which) => unitsIn(lines, which) > 0).length === 1;
    if (oneOff) reasons.push({ text: "Bought in only one of the last 3 months", values: {} });

    let need = expected;
    let perOrder: number | null = null;
    if (!fresh) {
      const inShop = input.inShop?.(key) ?? null;
      // Uncounted goods cannot be taken off, but this month's orders can.
      const coming = inShop === null ? (input.orderedAlready?.(key) ?? 0) : (input.onTheWay?.(key) ?? 0);
      need -= (inShop ?? 0) + coming;
      if ((inShop ?? 0) > 0 || coming > 0) {
        reasons.push({
          text: "{expected} needed, {shop} in the shop, {coming} on the way",
          values: { expected: round(expected, 0), shop: round(inShop ?? 0, 1), coming: round(coming, 1) },
        });
      }
    }
    const suggested = need <= 0 ? 0 : Math.max(1, Math.round(inUnit(need)));
    if (suggested === 0) reasons.push({ text: "There is enough for this month", values: {} });

    if (fresh && suggested > 0) {
      const orders = new Set(considered.filter((line) => months.includes(monthOf(line.day))).map((line) => line.order_id)).size;
      const times = Math.max(1, Math.round(orders / Math.max(1, months.length)));
      if (times > 1) {
        perOrder = Math.max(1, Math.round(suggested / times));
        reasons.push({ text: "Fresh: about {times} orders a month, {quantity} each time", values: { times, quantity: perOrder } });
      }
    }

    const plan = plans.get(usual) ?? { pattern: patternOf(past, usual, recent.slice(0, shopMonths)), lines: [] };
    plan.lines.push({
      catalogue_item_id,
      unit,
      last_quantity: round(inUnit(unitsIn(lines, recent[0]))),
      suggested,
      selected: suggested > 0 && !oneOff && !returning,
      per_order: perOrder,
      reasons,
    });
    plans.set(usual, plan);
  }
  // What is to be ordered comes first; the largest reasons to look stay in the order they were first bought.
  for (const plan of plans.values()) plan.lines.sort((a, b) => Number(b.selected) - Number(a.selected));
  return plans;
}

/** The agency bought from most often, recent months counting more; on a tie, the latest. */
function usualAgency(lines: HistoryLine[], month: string): string {
  const score = new Map<string, { points: number; last: string }>();
  for (const line of lines) {
    const points = WEIGHTS[monthsBetween(line.day, month) - 1] ?? 1;
    const so = score.get(line.distributor_id) ?? { points: 0, last: "" };
    score.set(line.distributor_id, { points: so.points + points, last: line.day > so.last ? line.day : so.last });
  }
  return [...score].sort(([, a], [, b]) => b.points - a.points || (a.last < b.last ? 1 : -1))[0][0];
}

function patternOf(history: HistoryLine[], distributorId: string, months: string[]): Pattern {
  const days = new Map<string, string>();
  for (const line of history) {
    if (line.distributor_id === distributorId && months.includes(monthOf(line.day))) days.set(line.order_id, line.day);
  }
  const counts = new Map<number, number>();
  for (const day of days.values()) counts.set(weekdayOf(day), (counts.get(weekdayOf(day)) ?? 0) + 1);
  return {
    per_month: Math.max(1, Math.round(days.size / Math.max(1, months.length))),
    weekdays: [...counts]
      .filter(([, times]) => times >= 2 && times >= days.size / 4)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([weekday]) => weekday)
      .sort(),
  };
}

/**
 * How busy a month is for a season group. With a whole year of the shop's own
 * orders, its own months say; before that, the estimates of domain/season.ts.
 */
function seasonFactors(input: PlanInput, past: HistoryLine[], firstMonth: string) {
  const own = new Map<SeasonGroup, number[]>();
  if (monthsBetween(firstMonth, input.month) >= 12) {
    for (const group of ["ice_cream", "cold_drinks"] as const) {
      const year = Array<number>(12).fill(0);
      for (const line of past) {
        if (monthsBetween(line.day, input.month) > 12 || seasonGroupOf(input.labelOf(line.key)) !== group) continue;
        year[Number(line.day.slice(5, 7)) - 1] += line.quantity * line.units_per;
      }
      const average = year.reduce((sum, units) => sum + units, 0) / 12;
      if (average > 0) own.set(group, year.map((units) => Math.max(0.1, units / average)));
    }
  }
  return (group: SeasonGroup, month: string): number =>
    own.get(group)?.[Number(month.slice(5, 7)) - 1] ?? seasonFactor(group, month);
}
