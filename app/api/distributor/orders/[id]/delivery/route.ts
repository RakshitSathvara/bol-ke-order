import { NextResponse } from "next/server";
import { distributorScope, unauthorized } from "@/lib/auth/guard";
import { answerProblem, changeDeliveryDay } from "@/lib/distributor/store";
import { UUID } from "@/lib/orders/http";
import { readJson, shopErrorResponse } from "@/lib/shop/http";
import { checkNote } from "@/lib/shop/validate";

export const maxDuration = 10;

/**
 * POST /api/distributor/orders/:id/delivery -> { order }
 *   { expected_date }          a new delivery day; the shop is told
 *   { agree: true }            the problem the shop reported is right
 *   { agree: false, reply }    an answer to the shop; the problem stays open
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "invalid_order_id" }, { status: 400 });
  const body = (await readJson(request)) as { expected_date?: unknown; agree?: unknown; reply?: unknown } | null;
  try {
    if (body && "expected_date" in body) {
      return NextResponse.json({ order: await changeDeliveryDay(scope, id, body.expected_date) });
    }
    const reply = checkNote(body?.reply);
    if (typeof body?.agree !== "boolean" || reply === undefined || (!body.agree && reply === null)) {
      return NextResponse.json({ error: "invalid_field", field: "reply" }, { status: 400 });
    }
    return NextResponse.json({ order: await answerProblem(scope, id, { agree: body.agree, reply }) });
  } catch (error) {
    return shopErrorResponse(error);
  }
}
