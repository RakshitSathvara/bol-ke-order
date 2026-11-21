import { NextResponse } from "next/server";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { UUID, orderErrorResponse } from "@/lib/orders/http";
import { getOrder } from "@/lib/orders/store";
import { summariseOrder } from "@/lib/orders/summary";

export const maxDuration = 10;

/**
 * POST /api/store/orders/:id/summary -> { summary_hi, speech_text }
 * The readback sentence, built in code from the saved lines. The phone plays
 * speech_text through /api/store/tts. Refused (409) while the order is empty
 * or a question is still open, so nothing unfinished is offered for sending.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  const { id } = await params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "invalid_order_id" }, { status: 400 });
  }
  try {
    const summary = summariseOrder(await getOrder(scope.shopId, id));
    if (!summary.ok) {
      return NextResponse.json({ error: summary.reason }, { status: 409 });
    }
    const saved = await db()
      .from("orders")
      .update({ summary_hi: summary.summary_hi })
      .eq("id", id)
      .eq("shop_id", scope.shopId);
    if (saved.error) console.error("summary: save failed", saved.error.code);
    return NextResponse.json({
      summary_hi: summary.summary_hi,
      speech_text: summary.speech_text,
    });
  } catch (error) {
    return orderErrorResponse(error);
  }
}
