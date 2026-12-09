import { isDay, today } from "@/lib/dates";
import { storeRoute } from "@/lib/shop/api";
import { billsOn, openBill } from "@/lib/stock/bills";

export const maxDuration = 10;

/** GET /api/store/bills?day= -> { open, bills }: the customer being served, and the day's closed bills. */
export const GET = storeRoute(async ({ scope, request }) => {
  const day = new URL(request.url).searchParams.get("day");
  const [open, bills] = await Promise.all([
    openBill(scope.shopId),
    billsOn(scope.shopId, isDay(day) ? day : today()),
  ]);
  return { open, bills };
});
