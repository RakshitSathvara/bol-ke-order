import "server-only";
import { addDays, startOfDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { money } from "@/lib/orders/compute";
import { fail } from "@/lib/shop/errors";
import { dayReport, type DayReport, type Loss, type Sale } from "@/lib/stock/compute";

/** The Accountant: one day's accounts, worked out from what was sold, lost and paid. */

export type DayAccounts = DayReport & {
  day: string;
  bills: number;
  losses: (Loss & { value: number })[];
  /** Money paid to agencies that day: shown apart, because it is not a loss. */
  agency_payments: { total: number; cash: number; online: number; waiting: number };
};

export async function accountsFor(shopId: string, day: string): Promise<DayAccounts> {
  const from = startOfDay(day).toISOString();
  const until = startOfDay(addDays(day, 1)).toISOString();
  const [bills, moves, payments] = await Promise.all([
    db()
      .from("bills")
      .select("payment_method, bill_lines(quantity, returned, selling_price, unit_cost)")
      .eq("shop_id", shopId)
      .eq("status", "closed")
      .gte("closed_at", from)
      .lt("closed_at", until)
      .limit(1000),
    db()
      .from("stock_moves")
      .select("change, reason, unit_cost, shop_items(label)")
      .eq("shop_id", shopId)
      .in("reason", ["expired", "damaged", "lost"])
      .gte("created_at", from)
      .lt("created_at", until)
      .limit(1000),
    db()
      .from("payments")
      .select("amount, method, status")
      .eq("shop_id", shopId)
      .eq("kind", "payment")
      .neq("status", "rejected")
      .eq("paid_on", day),
  ]);
  if (bills.error) fail("day's bills", bills.error.code);
  if (moves.error) fail("day's losses", moves.error.code);
  if (payments.error) fail("day's payments", payments.error.code);

  const sales = bills.data!.flatMap((bill) =>
    bill.bill_lines.map(
      (line): Sale => ({
        method: bill.payment_method,
        quantity: Number(line.quantity) - Number(line.returned),
        selling_price: Number(line.selling_price ?? 0),
        unit_cost: line.unit_cost === null ? null : Number(line.unit_cost),
      }),
    ),
  );
  const losses = (
    moves.data as unknown as {
      change: number | string;
      reason: Loss["reason"];
      unit_cost: number | string | null;
      shop_items: { label: string };
    }[]
  ).map((move) => {
    const quantity = -Number(move.change);
    const unitCost = move.unit_cost === null ? null : Number(move.unit_cost);
    return {
      label: move.shop_items.label,
      quantity,
      unit_cost: unitCost,
      reason: move.reason,
      value: money(quantity * (unitCost ?? 0)),
    };
  });
  const paid = (match: (row: { method: string | null; status: string }) => boolean) =>
    money(payments.data!.filter(match).reduce((sum, row) => sum + Number(row.amount), 0));
  return {
    day,
    bills: bills.data!.length,
    ...dayReport(sales, losses),
    losses,
    agency_payments: {
      total: paid(() => true),
      cash: paid((row) => row.method === "cash"),
      online: paid((row) => row.method === "online"),
      waiting: paid((row) => row.status === "waiting"),
    },
  };
}
