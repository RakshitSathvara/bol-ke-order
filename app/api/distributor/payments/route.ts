import { checkEntry, listAccounts, recordEntry, type PaymentScope } from "@/lib/payments/store";
import { bodyOf, isId, distributorRoute } from "@/lib/shop/api";
import { FieldError } from "@/lib/shop/errors";

export const maxDuration = 10;

/** GET /api/distributor/payments -> { accounts }: one for each shop, with its balance and every entry. */
export const GET = distributorRoute(async ({ scope }) => ({
  accounts: await listAccounts({ side: "distributor", distributorId: scope.distributorId }),
}));

/**
 * POST /api/distributor/payments { with, kind, amount, method, paid_on?, order_id?, note? } -> { accounts }
 * Records a payment, or the opening balance. It counts once the shop confirms it.
 */
export const POST = distributorRoute(async ({ scope, request }) => {
  const entry = checkEntry(await bodyOf(request));
  if (!isId(entry.with) || (entry.order_id !== null && !isId(entry.order_id))) throw new FieldError("with");
  const me: PaymentScope = { side: "distributor", distributorId: scope.distributorId };
  await recordEntry(me, entry);
  return { accounts: await listAccounts(me) };
});
