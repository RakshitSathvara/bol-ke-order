import "server-only";
import { seasonGroupOf, type SeasonGroup } from "@/domain/season";
import { monthOf, today } from "@/lib/dates";
import { db } from "@/lib/db";
import { ensureMonthlyDrafts } from "@/lib/drafts/store";
import { listPending, stillListed, type PendingItem } from "@/lib/orders/pending";
import { FieldError, fail } from "@/lib/shop/errors";
import type { StoreScope } from "@/lib/shop/store";
import { isLow, listStock } from "@/lib/stock/store";
import { REMINDER_TYPES, remindersFor, type Reminder, type ReminderFacts, type ReminderType } from "./compute";

/** The Notifier: what the shop should know now, and what it has been told already. */

async function readFacts(scope: StoreScope): Promise<ReminderFacts> {
  const day = today();
  await ensureMonthlyDrafts(scope);
  const [orders, drafts, pending, stock] = await Promise.all([
    db()
      .from("orders")
      .select("id, status, distributor_id, expected_date, delivered_at, confirmed_at")
      .eq("shop_id", scope.shopId)
      .in("status", ["accepted", "dispatched"])
      .not("expected_date", "is", null)
      .order("expected_date"),
    db().from("monthly_drafts").select("id, month, status").eq("shop_id", scope.shopId).eq("month", monthOf(day)),
    listPending(scope.shopId, scope.distributors),
    listStock(scope.shopId),
  ]);
  if (orders.error) fail("reminder orders", orders.error.code);
  if (drafts.error) fail("reminder drafts", drafts.error.code);
  return {
    today: day,
    orders: orders.data!.map((order) => ({
      ...order,
      distributor_name: scope.distributors.find((one) => one.id === order.distributor_id)?.name ?? null,
    })),
    drafts: drafts.data!,
    pending: await cameBack(scope.shopId, pending),
    low: stock.filter(isLow),
    seasonGroups: [
      ...new Set(stock.map((item) => seasonGroupOf(item.label)).filter((group): group is SeasonGroup => group !== null)),
    ],
  };
}

/** Leaves out what never went out of stock; once an item has, its return is told. */
async function cameBack(shopId: string, pending: PendingItem[]): Promise<PendingItem[]> {
  if (pending.length === 0) return [];
  const listed = await db()
    .from("reminders_told")
    .select("key")
    .eq("shop_id", shopId)
    .in("key", pending.map((item) => stillListed(item.id)));
  if (listed.error) fail("pending notes", listed.error.code);
  const all = new Set(listed.data!.map((row) => row.key));
  const gone = pending.filter((item) => item.offers.length === 0 && all.has(stillListed(item.id)));
  if (gone.length > 0) {
    const cleared = await db()
      .from("reminders_told")
      .delete()
      .eq("shop_id", shopId)
      .in("key", gone.map((item) => stillListed(item.id)));
    if (cleared.error) fail("pending notes", cleared.error.code);
  }
  return pending.filter((item) => item.offers.length > 0 && !all.has(stillListed(item.id)));
}

async function readOff(shopId: string): Promise<ReminderType[]> {
  const { data, error } = await db().from("shops").select("reminders_off").eq("id", shopId).single();
  if (error) fail("reminder settings", error.code);
  return data!.reminders_off as ReminderType[];
}

export type ReminderList = {
  /** Everything that is true now. */
  now: Reminder[];
  /** Those the shop has not been told yet. */
  fresh: Reminder[];
  off: ReminderType[];
};

export async function listReminders(scope: StoreScope): Promise<ReminderList> {
  const [facts, off] = await Promise.all([readFacts(scope), readOff(scope.shopId)]);
  const now = remindersFor(facts, off);
  const keys = now.flatMap((reminder) => reminder.keys);
  if (keys.length === 0) return { now, fresh: [], off };
  const told = await db().from("reminders_told").select("key").eq("shop_id", scope.shopId).in("key", keys);
  if (told.error) fail("told reminders", told.error.code);
  return { now, fresh: remindersFor(facts, off, new Set(told.data!.map((row) => row.key))), off };
}

/** Remembers that these were shown, so they do not come again. */
export async function markTold(shopId: string, keys: unknown): Promise<void> {
  if (!Array.isArray(keys) || keys.length > 500 || keys.some((key) => typeof key !== "string" || key.length > 200)) {
    throw new FieldError("keys");
  }
  if (keys.length === 0) return;
  const { error } = await db()
    .from("reminders_told")
    .upsert(keys.map((key: string) => ({ shop_id: shopId, key })), { onConflict: "shop_id,key", ignoreDuplicates: true });
  if (error) fail("reminder mark", error.code);
}

/** The types of reminder the shop does not want. */
export async function setRemindersOff(shopId: string, off: unknown): Promise<void> {
  if (!Array.isArray(off) || off.some((type) => !REMINDER_TYPES.includes(type))) throw new FieldError("off");
  const { error } = await db().from("shops").update({ reminders_off: [...new Set(off)] }).eq("id", shopId);
  if (error) fail("reminder settings", error.code);
}
