import { listReminders, markTold, setRemindersOff } from "@/lib/reminders/store";
import { bodyOf, storeRoute } from "@/lib/shop/api";

export const maxDuration = 15;

/** GET /api/store/reminders -> { now, fresh, off }: all that is true, and what has not been told yet. */
export const GET = storeRoute(async ({ scope }) => listReminders(scope));

/** POST /api/store/reminders { keys } -> { ok }: these have been shown. */
export const POST = storeRoute(async ({ scope, request }) => {
  await markTold(scope.shopId, (await bodyOf(request)).keys);
  return { ok: true };
});

/** PUT /api/store/reminders { off } -> { ok }: the types the shop does not want. */
export const PUT = storeRoute(async ({ scope, request }) => {
  await setRemindersOff(scope.shopId, (await bodyOf(request)).off);
  return { ok: true };
});
