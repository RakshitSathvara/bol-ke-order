import { accountsFor } from "@/lib/accounts/store";
import { isDay, today } from "@/lib/dates";
import { storeRoute } from "@/lib/shop/api";

export const maxDuration = 10;

/** GET /api/store/accounts?day=yyyy-mm-dd -> { accounts } for that day, or today. */
export const GET = storeRoute(async ({ scope, request }) => {
  const day = new URL(request.url).searchParams.get("day");
  return { accounts: await accountsFor(scope.shopId, isDay(day) && day <= today() ? day : today()) };
});
