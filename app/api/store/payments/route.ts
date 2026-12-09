import { checkEntry, listAccounts, recordEntry, type PaymentScope } from "@/lib/payments/store";
import { bodyOf, isId, storeRoute } from "@/lib/shop/api";
import { FieldError } from "@/lib/shop/errors";

export const maxDuration = 10;

/** GET /api/store/payments -> { accounts }: one for each agency, with its balance and every entry. */
export const GET = storeRoute(async ({ scope }) => ({
  accounts: await listAccounts({ side: "shop", shopId: scope.shopId }),
}));

/**
 * POST /api/store/payments { with, kind, amount, method, paid_on?, order_id?, note? } -> { accounts }
 * Records a payment, or the opening balance. It counts once the agency confirms it.
 */
export const POST = storeRoute(async ({ scope, request }) => {
  const entry = checkEntry(await bodyOf(request));
  if (!isId(entry.with) || (entry.order_id !== null && !isId(entry.order_id))) throw new FieldError("with");
  const me: PaymentScope = { side: "shop", shopId: scope.shopId };
  await recordEntry(me, entry);
  return { accounts: await listAccounts(me) };
});
