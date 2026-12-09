import { NextResponse } from "next/server";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { UUID, orderErrorResponse } from "@/lib/orders/http";
import { questionKind } from "@/lib/orders/price";
import { answerQuestion } from "@/lib/orders/store";

export const maxDuration = 10;

/**
 * POST /api/store/orders/:id/ask { utterance_id, understood? } -> { answer_hi, speech_text }
 * Answers a spoken question from the catalogue:
 *   price      "1 carton के कितने रुपये हैं?"
 *   pack size  "1 carton में कितने Surf Excel आते हैं?"
 * 422 not_a_question if the words are something else; 404 unknown_product if
 * it cannot tell which product is meant or has no figure for it.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  const { id } = await params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "invalid_order_id" }, { status: 400 });
  }
  let body: { utterance_id?: unknown; understood?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  if (typeof body.utterance_id !== "string" || !UUID.test(body.utterance_id)) {
    return NextResponse.json({ error: "invalid_utterance_id" }, { status: 400 });
  }

  const utterance = await db()
    .from("utterances")
    .select("transcript, orders!inner(shop_id)")
    .eq("id", body.utterance_id)
    .eq("order_id", id)
    .eq("orders.shop_id", scope.shopId)
    .maybeSingle();
  if (utterance.error) return NextResponse.json({ error: "server" }, { status: 500 });
  if (!utterance.data) {
    return NextResponse.json({ error: "utterance_not_found" }, { status: 404 });
  }
  const transcript = utterance.data.transcript ?? "";
  // Understood by meaning as a question about a rate, in words the list below does not know.
  const kind = questionKind(transcript) ?? (body.understood === true ? "price" : null);
  if (!kind) {
    return NextResponse.json({ error: "not_a_question" }, { status: 422 });
  }

  try {
    const answer = await answerQuestion(scope.shopId, id, transcript, kind);
    if (!answer) return NextResponse.json({ error: "unknown_product" }, { status: 404 });
    return NextResponse.json(answer);
  } catch (error) {
    return orderErrorResponse(error);
  }
}
