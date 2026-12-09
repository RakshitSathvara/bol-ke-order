import { answerEntry, correctEntry, listAccounts, type PaymentScope } from "@/lib/payments/store";
import { bodyOf, storeRoute } from "@/lib/shop/api";

export const maxDuration = 10;

/**
 * POST /api/store/payments/:id -> { accounts }
 *   { confirm: boolean }    answers an entry the agency recorded
 *   { correct: number, note? }    puts a confirmed entry right, beside it
 */
export const POST = storeRoute(async ({ scope, request, id }) => {
  const body = await bodyOf(request);
  const me: PaymentScope = { side: "shop", shopId: scope.shopId };
  if ("correct" in body) await correctEntry(me, id, body.correct, body.note);
  else await answerEntry(me, id, body.confirm === true);
  return { accounts: await listAccounts(me) };
});
