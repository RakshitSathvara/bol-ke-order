import type { Unit } from "@/domain/schema";
import { money, unitsPerOrderUnit, type Packing } from "@/lib/orders/compute";

/**
 * The arithmetic of the shop's stock and its customers' bills. Pure, so it is
 * unit-tested. Stock is counted in what the shop sells: pieces, kg or litres.
 */

export type StockUnit = "piece" | "box" | "kg" | "litre" | "packet";

/** Three decimals: 250 g of sugar is 0.25 kg. */
export const amount = (value: number): number => Math.round(value * 1000) / 1000;

/** What the shop counts a catalogue product in, and how many of them one selling unit is. */
export function stockUnitOf(packing: Packing): { unit: StockUnit; per: number } {
  if (packing.unit === "carton") return { unit: "piece", per: packing.case_size ?? 1 };
  if (packing.unit === "dozen") return { unit: "piece", per: 12 };
  return { unit: packing.unit ?? "piece", per: 1 };
}

/** "2 carton" of an item counted in pieces, as pieces. Null when the size is not known. */
export function inStockUnit(
  quantity: number,
  unit: Unit,
  item: { unit: StockUnit; case_size: number | null; box_size: number | null },
): number | null {
  const per = unitsPerOrderUnit(unit, item);
  return per === null ? null : amount(quantity * per);
}

export type Availability = "available" | "less" | "finished";

/** What a customer can have of what they asked for. Nothing finished is ever charged. */
export function availability(asked: number, inStock: number): { state: Availability; quantity: number } {
  if (inStock <= 0) return { state: "finished", quantity: 0 };
  return inStock < asked ? { state: "less", quantity: amount(inStock) } : { state: "available", quantity: asked };
}

export type BillAmount = { quantity: number; selling_price: number | null };

export const billTotal = (lines: BillAmount[]): number =>
  money(lines.reduce((sum, line) => sum + money(line.quantity * (line.selling_price ?? 0)), 0));

// --- The day's accounts ------------------------------------------------------

export type Sale = {
  method: "cash" | "online";
  /** Kept, after returns. */
  quantity: number;
  selling_price: number;
  /** Null when the shop has never entered what the goods cost. */
  unit_cost: number | null;
};

export type Loss = { label: string; quantity: number; unit_cost: number | null; reason: "expired" | "damaged" | "lost" };

export type Split = { total: number; cash: number; online: number };

export type DayReport = {
  sales: Split;
  /** What the goods sold had cost the shop. */
  cost: Split;
  /** Profit before losses. */
  profit: Split;
  /** Goods expired, damaged or lost, at cost. */
  loss: number;
  day_profit: number;
  /** Sales and losses whose cost is not known: their profit is not counted as real. */
  cost_unknown: number;
};

/** Sales less what the goods cost, less goods lost. Paying an agency is not a loss and is not in here. */
export function dayReport(sales: Sale[], losses: Loss[]): DayReport {
  const add = (pick: (sale: Sale) => number): Split => {
    const of = (method: Sale["method"]) =>
      money(sales.filter((sale) => sale.method === method).reduce((sum, sale) => sum + money(pick(sale)), 0));
    const cash = of("cash");
    const online = of("online");
    return { total: money(cash + online), cash, online };
  };
  const takings = add((sale) => sale.quantity * sale.selling_price);
  const cost = add((sale) => sale.quantity * (sale.unit_cost ?? 0));
  const profit: Split = {
    total: money(takings.total - cost.total),
    cash: money(takings.cash - cost.cash),
    online: money(takings.online - cost.online),
  };
  const loss = money(losses.reduce((sum, one) => sum + money(one.quantity * (one.unit_cost ?? 0)), 0));
  return {
    sales: takings,
    cost,
    profit,
    loss,
    day_profit: money(profit.total - loss),
    cost_unknown:
      sales.filter((sale) => sale.quantity > 0 && sale.unit_cost === null).length +
      losses.filter((one) => one.unit_cost === null).length,
  };
}
