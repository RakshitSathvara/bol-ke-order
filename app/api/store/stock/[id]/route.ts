import { bodyOf, storeRoute } from "@/lib/shop/api";
import { changeItem, getItem, itemHistory, removeStock, setCount } from "@/lib/stock/store";

export const maxDuration = 10;

/** GET /api/store/stock/:id -> { item, history }: every change to it, newest first. */
export const GET = storeRoute(async ({ scope, id }) => ({
  item: await getItem(scope.shopId, id),
  history: await itemHistory(scope.shopId, id),
}));

/**
 * POST /api/store/stock/:id -> { item }
 *   { count, unit? }              how many there are: the first time, the starting stock
 *   { remove, reason, unit? }     expired, damaged or lost goods
 */
export const POST = storeRoute(async ({ scope, request, id }) => {
  const body = await bodyOf(request);
  return {
    item:
      "remove" in body
        ? await removeStock(scope.shopId, id, body.remove, body.reason, body.unit)
        : await setCount(scope.shopId, id, body.count, body.unit),
  };
});

/** PATCH /api/store/stock/:id { selling_price?, low_level? } -> { item } */
export const PATCH = storeRoute(async ({ scope, request, id }) => ({
  item: await changeItem(scope.shopId, id, await bodyOf(request)),
}));
