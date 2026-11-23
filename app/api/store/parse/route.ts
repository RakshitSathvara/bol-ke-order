import { NextResponse } from "next/server";
import {
  ParseError,
  claudeOrderParser,
  type ParseErrorCode,
} from "@/lib/adapters/parseOrder";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { buildCandidates, matchUnresolved, supabaseMatchFn } from "@/lib/match/matcher";
import { env } from "@/lib/env";
import { PLACED_STATUSES } from "@/lib/orders/store";
import { validateParsedOrder } from "@/lib/parse/validate";
import type { OrderLine } from "@/domain/schema";

export const maxDuration = 30;

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STATUS_FOR: Record<ParseErrorCode, number> = {
  credit: 503,
  key: 503,
  rate_limit: 429,
  timeout: 504,
  refused: 422,
  truncated: 502,
  vendor: 502,
};

const LINE_COLUMNS =
  "brand, item, variant, pack_size, quantity, unit, raw_phrase, catalogue_item_id, confidence";

type LineRow = Pick<
  OrderLine,
  "brand" | "item" | "variant" | "pack_size" | "quantity" | "unit" | "raw_phrase" | "catalogue_item_id"
> & { confidence: number | null };

/** A line on the open order also says whether it is still waiting on the shopkeeper. */
type CurrentRow = LineRow & { clarification: unknown };

function toOrderLine(row: LineRow): OrderLine {
  return {
    ...row,
    confidence: row.confidence ?? 0,
    needs_quantity: row.quantity === null,
    replaces_line_index: null,
  };
}

/**
 * POST /api/store/parse { order_id, utterance_id }
 * -> { lines: OrderLine[], clarifications: Clarification[], removes_line_indexes: number[] }
 *
 * The transcript is read from the saved utterance, not from the request, so
 * the only text that reaches the model is what speech-to-text produced.
 * Nothing is saved here except parse_ms; the phone saves lines separately.
 */
export async function POST(request: Request) {
  const scope = await storeScope();
  if (!scope) return unauthorized();

  let body: { order_id?: unknown; utterance_id?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const { order_id: orderId, utterance_id: utteranceId } = body;
  if (typeof orderId !== "string" || !UUID.test(orderId)) {
    return NextResponse.json({ error: "invalid_order_id" }, { status: 400 });
  }
  if (typeof utteranceId !== "string" || !UUID.test(utteranceId)) {
    return NextResponse.json({ error: "invalid_utterance_id" }, { status: 400 });
  }

  const utterance = await db()
    .from("utterances")
    .select("id, transcript, orders!inner(id, shop_id)")
    .eq("id", utteranceId)
    .eq("order_id", orderId)
    .eq("orders.shop_id", scope.shopId)
    .maybeSingle();
  if (utterance.error) {
    console.error("parse: utterance lookup failed", utterance.error.code);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
  if (!utterance.data) {
    return NextResponse.json({ error: "utterance_not_found" }, { status: 404 });
  }
  const transcript = (utterance.data.transcript ?? "").trim();
  if (!transcript) {
    return NextResponse.json({ lines: [], clarifications: [], removes_line_indexes: [] });
  }

  // Lines already on this order, and the shop's last sent order.
  const [current, lastOrder] = await Promise.all([
    db()
      .from("order_lines")
      .select(`${LINE_COLUMNS}, clarification`)
      .eq("order_id", orderId)
      .order("line_index"),
    db()
      .from("orders")
      .select(`id, order_lines(${LINE_COLUMNS}, line_index)`)
      .eq("shop_id", scope.shopId)
      .in("status", PLACED_STATUSES)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (current.error || lastOrder.error) {
    console.error("parse: order context lookup failed");
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
  const currentLines = (current.data as CurrentRow[]).map(({ clarification, ...row }) => ({
    ...toOrderLine(row),
    // An open question, or no catalogue match: he may say this one again.
    unresolved: clarification !== null || row.catalogue_item_id === null,
  }));
  const lastOrderLines = (
    (lastOrder.data?.order_lines ?? []) as (LineRow & { line_index: number })[]
  )
    .sort((a, b) => a.line_index - b.line_index)
    .map(toOrderLine);

  const apiKey = env().ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "parser_not_configured" }, { status: 503 });
  }

  // Catalogue candidates for each product phrase, from this distributor only.
  const matchFn = supabaseMatchFn(db(), scope.distributorId, scope.shopId);
  let matched;
  try {
    matched = await buildCandidates(transcript, matchFn);
  } catch {
    console.error("parse: catalogue match failed");
    return NextResponse.json({ error: "server" }, { status: 500 });
  }

  const startedAt = performance.now();
  let parsed;
  try {
    parsed = await claudeOrderParser({
      apiKey,
      workspaceId: env().ANTHROPIC_WORKSPACE_ID,
    }).parseOrder({
      transcript,
      currentLines,
      lastOrderLines,
      candidates: matched.candidates,
    });
  } catch (error) {
    const code = error instanceof ParseError ? error.code : "vendor";
    const vendorStatus = error instanceof ParseError ? error.status : undefined;
    const detail = error instanceof ParseError ? error.detail : undefined;
    console.error("parse: model call failed", code, vendorStatus ?? "", detail ?? "");
    return NextResponse.json({ error: code }, { status: STATUS_FOR[code] });
  }
  const parseMs = Math.round(performance.now() - startedAt);

  const checked = validateParsedOrder(parsed, {
    // A copied or corrected line may keep the id it already had.
    candidateIds: new Set([
      ...matched.candidateIds,
      ...[...currentLines, ...lastOrderLines]
        .map((line) => line.catalogue_item_id)
        .filter((id): id is string => id !== null),
    ]),
    currentLineCount: currentLines.length,
  });
  // Lines the model understood but could not tie to a catalogue item get a second look.
  const result = await matchUnresolved(checked, matchFn);

  const timing = await db()
    .from("utterances")
    .update({ parse_ms: parseMs })
    .eq("id", utteranceId);
  if (timing.error) console.error("parse: timing update failed", timing.error.code);

  return NextResponse.json(result);
}
