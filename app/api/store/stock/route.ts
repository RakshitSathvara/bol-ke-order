import { bodyOf, isId, storeRoute } from "@/lib/shop/api";
import { FieldError } from "@/lib/shop/errors";
import { keepItem, listStock, setCount } from "@/lib/stock/store";

export const maxDuration = 10;

/** GET /api/store/stock -> { items }: the shop's own stock, low items first. */
export const GET = storeRoute(async ({ scope }) => ({ items: await listStock(scope.shopId) }));

/** POST /api/store/stock { catalogue_item_id, quantity, unit? } -> { items }: starts keeping a product. */
export const POST = storeRoute(async ({ scope, request }) => {
  const { catalogue_item_id, quantity, unit } = await bodyOf(request);
  if (!isId(catalogue_item_id)) throw new FieldError("catalogue_item_id");
  const item = await keepItem(scope.shopId, scope.distributors.map((one) => one.id), catalogue_item_id);
  await setCount(scope.shopId, item.id, quantity, unit);
  return { items: await listStock(scope.shopId) };
});
