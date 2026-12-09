import { settleShortage } from "@/lib/orders/shortage";
import { bodyOf, isId, storeRoute } from "@/lib/shop/api";
import { FieldError } from "@/lib/shop/errors";

export const maxDuration = 10;

/**
 * POST /api/store/orders/:id/shortage { line_index, action, distributor_id? } -> { order }
 * What to do about goods the agency could not supply: "next_order" from the
 * agency named, "pending", or "ignored".
 */
export const POST = storeRoute(async ({ scope, request, id }) => {
  const { line_index, action, distributor_id } = await bodyOf(request);
  if (!Number.isInteger(line_index)) throw new FieldError("line_index");
  if (action !== "next_order" && action !== "pending" && action !== "ignored") throw new FieldError("action");
  return {
    order: await settleShortage(scope.shopId, id, line_index as number, action, isId(distributor_id) ? distributor_id : null),
  };
});
