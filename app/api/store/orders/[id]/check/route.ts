import { bodyOf, storeRoute } from "@/lib/shop/api";
import { checkDelivery } from "@/lib/stock/store";

export const maxDuration = 10;

/**
 * POST /api/store/orders/:id/check { lines? } -> { order, not_counted }
 * What the shop received of a delivered order: [{ line_index,
 * received_quantity, received_reason, received_note? }]. Lines left out
 * arrived in full, so an empty body is "All received".
 */
export const POST = storeRoute(async ({ scope, request, id }) =>
  checkDelivery(scope.shopId, id, (await bodyOf(request)).lines),
);
