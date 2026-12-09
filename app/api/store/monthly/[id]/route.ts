import {
  addFreshAgain,
  approveMonthlyDraft,
  changeMonthlyLine,
  listMonthlyDrafts,
  skipMonthlyDraft,
} from "@/lib/drafts/store";
import { bodyOf, isId, storeRoute } from "@/lib/shop/api";
import { FieldError } from "@/lib/shop/errors";

export const maxDuration = 15;

/** PATCH /api/store/monthly/:id { line_id, quantity?, selected? } -> { drafts } */
export const PATCH = storeRoute(async ({ scope, request, id }) => {
  const { line_id, quantity, selected } = await bodyOf(request);
  if (!isId(line_id)) throw new FieldError("line_id");
  await changeMonthlyLine(scope, id, line_id, { quantity, selected });
  return { drafts: await listMonthlyDrafts(scope) };
});

/**
 * POST /api/store/monthly/:id { action } -> { drafts, choose?, added? }
 *   approve { choices? }   moves the wanted items to the open order. `choose` lists
 *                          lines already on it that need "order" or "draft" first.
 *   skip, unskip
 *   fresh { line_id }      one more order's worth of a fresh item
 */
export const POST = storeRoute(async ({ scope, request, id }) => {
  const { action, choices, line_id } = await bodyOf(request);
  let result = {};
  if (action === "approve") {
    const given = typeof choices === "object" && choices !== null ? (choices as Record<string, unknown>) : {};
    result = await approveMonthlyDraft(scope, id, given);
  } else if (action === "skip" || action === "unskip") {
    await skipMonthlyDraft(scope, id, action === "unskip");
  } else if (action === "fresh" && isId(line_id)) {
    await addFreshAgain(scope, id, line_id);
  } else {
    throw new FieldError("action");
  }
  return { drafts: await listMonthlyDrafts(scope), ...result };
});
