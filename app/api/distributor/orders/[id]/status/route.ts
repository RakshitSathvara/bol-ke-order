import { NextResponse } from "next/server";
import { distributorScope, unauthorized } from "@/lib/auth/guard";
import { isOrderAction } from "@/lib/distributor/status";
import { actOnOrder } from "@/lib/distributor/store";
import { UUID } from "@/lib/orders/http";
import { readJson, shopErrorResponse } from "@/lib/shop/http";
import { checkNote } from "@/lib/shop/validate";

export const maxDuration = 10;

/**
 * POST /api/distributor/orders/:id/status { action, note?, expected_date?, lines? } -> { order }
 * action: accept | decline | dispatch | deliver. Each only applies from the
 * status before it; anything else answers 409 conflict. The shop sees the new
 * status, and the note, on its Orders screen.
 *
 * Accepting needs expected_date (yyyy-mm-dd, not in the past). lines, as
 * [{ line_index, accepted_quantity }], says which items can be supplied only in
 * part or not at all (0); the rest are accepted in full. When nothing can be
 * supplied the answer is 400 with field "all_unavailable": decline instead.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  const { id } = await params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "invalid_order_id" }, { status: 400 });
  }
  const body = (await readJson(request)) as {
    action?: unknown;
    note?: unknown;
    expected_date?: unknown;
    lines?: unknown;
  } | null;
  if (!isOrderAction(body?.action)) {
    return NextResponse.json({ error: "invalid_field", field: "action" }, { status: 400 });
  }
  const note = checkNote(body?.note);
  if (note === undefined) {
    return NextResponse.json({ error: "invalid_field", field: "note" }, { status: 400 });
  }
  try {
    return NextResponse.json({ order: await actOnOrder(scope, id, body.action, note, body) });
  } catch (error) {
    return shopErrorResponse(error);
  }
}
