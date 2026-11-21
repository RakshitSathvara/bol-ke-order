import { NextResponse } from "next/server";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { UUID, orderErrorResponse } from "@/lib/orders/http";
import { getOrder, resolveLine } from "@/lib/orders/store";

export const maxDuration = 10;

/**
 * POST /api/store/orders/:id/resolve
 *   { line_index, utterance_id, source: "voice" }   a spoken answer
 *   { line_index, option_index, source: "tap" }     a tapped option
 * -> { resolved, alias_added, order }
 *
 * A spoken answer is read from the saved utterance, not from the request.
 * `resolved: false` means the words did not answer the question; the phone
 * then treats them as a new order line.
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
  let body: { line_index?: unknown; utterance_id?: unknown; option_index?: unknown; source?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const { line_index: lineIndex, utterance_id: utteranceId, option_index: optionIndex } = body;
  if (typeof lineIndex !== "number" || !Number.isInteger(lineIndex) || lineIndex < 0) {
    return NextResponse.json({ error: "invalid_line" }, { status: 400 });
  }

  try {
    if (body.source === "voice") {
      if (typeof utteranceId !== "string" || !UUID.test(utteranceId)) {
        return NextResponse.json({ error: "invalid_utterance_id" }, { status: 400 });
      }
      const utterance = await db()
        .from("utterances")
        .select("transcript, orders!inner(shop_id)")
        .eq("id", utteranceId)
        .eq("order_id", id)
        .eq("orders.shop_id", scope.shopId)
        .maybeSingle();
      if (utterance.error) return NextResponse.json({ error: "server" }, { status: 500 });
      if (!utterance.data) {
        return NextResponse.json({ error: "utterance_not_found" }, { status: 404 });
      }
      return NextResponse.json(
        await resolveLine(scope.shopId, id, lineIndex, utterance.data.transcript ?? "", "voice"),
      );
    }

    if (body.source === "tap") {
      const order = await getOrder(scope.shopId, id);
      const option =
        typeof optionIndex === "number"
          ? order.lines[lineIndex]?.clarification?.options[optionIndex]
          : undefined;
      if (option === undefined) {
        return NextResponse.json({ error: "invalid_option" }, { status: 400 });
      }
      return NextResponse.json(await resolveLine(scope.shopId, id, lineIndex, option, "tap"));
    }

    return NextResponse.json({ error: "invalid_source" }, { status: 400 });
  } catch (error) {
    return orderErrorResponse(error);
  }
}
