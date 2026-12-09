import { bodyOf, isId, storeRoute } from "@/lib/shop/api";
import { FieldError } from "@/lib/shop/errors";
import { cancelBill, returnGoods } from "@/lib/stock/bills";

export const maxDuration = 10;

/** DELETE /api/store/bills/:id -> { ok }: cancels it; goods of a closed bill go back into the stock. */
export const DELETE = storeRoute(async ({ scope, id }) => {
  await cancelBill(scope.shopId, id);
  return { ok: true };
});

/** POST /api/store/bills/:id { line_id, quantity, good } -> { bill }: goods a customer brought back. */
export const POST = storeRoute(async ({ scope, request, id }) => {
  const { line_id, quantity, good } = await bodyOf(request);
  if (!isId(line_id)) throw new FieldError("line_id");
  return { bill: await returnGoods(scope.shopId, id, line_id, quantity, good !== false) };
});
