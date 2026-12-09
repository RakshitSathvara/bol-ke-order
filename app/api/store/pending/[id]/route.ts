import { changePending, listPending, removePending } from "@/lib/orders/pending";
import { addToDraft } from "@/lib/orders/store";
import { MAX_QUANTITY } from "@/lib/parse/validate";
import { bodyOf, storeRoute } from "@/lib/shop/api";
import { FieldError, ShopError } from "@/lib/shop/errors";

export const maxDuration = 10;

/**
 * POST /api/store/pending/:id { distributor_id } -> { order }
 * "Add to order": puts the item on the open order from that agency. It leaves
 * the pending list once an order with it is sent.
 */
export const POST = storeRoute(async ({ scope, request, id }) => {
  const { distributor_id } = await bodyOf(request);
  const item = (await listPending(scope.shopId, scope.distributors)).find((one) => one.id === id);
  if (!item) throw new ShopError("not_found");
  const offer = item.offers.find((one) => one.distributor_id === distributor_id);
  if (!offer) throw new FieldError("distributor_id");
  const order = await addToDraft(scope.shopId, [
    // Set, not added: tapping twice asks for the same goods once.
    { catalogue_item_id: offer.catalogue_item_id, quantity: item.quantity, unit: item.unit, replace: true },
  ]);
  return { order };
});

/** PATCH /api/store/pending/:id { quantity } -> { items } */
export const PATCH = storeRoute(async ({ scope, request, id }) => {
  const { quantity } = await bodyOf(request);
  if (typeof quantity !== "number" || !(quantity > 0) || quantity > MAX_QUANTITY) throw new FieldError("quantity");
  await changePending(scope.shopId, id, quantity);
  return { items: await listPending(scope.shopId, scope.distributors) };
});

/** DELETE /api/store/pending/:id -> { items } */
export const DELETE = storeRoute(async ({ scope, id }) => {
  await removePending(scope.shopId, id);
  return { items: await listPending(scope.shopId, scope.distributors) };
});
