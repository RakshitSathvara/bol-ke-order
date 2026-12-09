import { NextResponse } from "next/server";
import {
  ParseError,
  claudeOrderParser,
  type ParseErrorCode,
} from "@/lib/adapters/parseOrder";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { askedButInNoCatalogue, buildCandidates, matchUnresolved, supabaseMatchFn } from "@/lib/match/matcher";
import { env } from "@/lib/env";
import { routeParsed } from "@/lib/orders/route";
import { PLACED_STATUSES, routingFor } from "@/lib/orders/store";
import { validateParsedOrder } from "@/lib/parse/validate";
import type { OrderLine } from "@/domain/schema";
import { asciiDigits } from "@/domain/speech";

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

/** A line on the open order also says whether it is still waiting on the shopkeeper, and whose it is. */
type CurrentRow = LineRow & { clarification: unknown; distributor_id: string | null };

/** Only these fields reach the model: not whose line it is, nor its position. */
function toOrderLine(row: LineRow): OrderLine {
  return {
    brand: row.brand,
    item: row.item,
    variant: row.variant,
    pack_size: row.pack_size,
    quantity: row.quantity,
    unit: row.unit,
    raw_phrase: row.raw_phrase,
    catalogue_item_id: row.catalogue_item_id,
    confidence: row.confidence ?? 0,
    needs_quantity: row.quantity === null,
    replaces_line_index: null,
  };
}

/**
 * POST /api/store/parse { order_id, utterance_id, part? }
 * -> { lines: OrderLine[], clarifications: Clarification[], removes_line_indexes: number[] }
 *
 * The transcript is read from the saved utterance, not from the request, so
 * the only text that reaches the model is what speech-to-text produced.
 * `part` is the stretch of it about this order, when he said several things
 * at once; words that are not in the transcript are ignored.
 * Nothing is saved here except parse_ms; the phone saves lines separately.
 */
export async function POST(request: Request) {
  const scope = await storeScope();
  if (!scope) return unauthorized();

  let body: { order_id?: unknown; utterance_id?: unknown; part?: unknown };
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
  const whole = (utterance.data.transcript ?? "").trim();
  const part = typeof body.part === "string" ? body.part.trim() : "";
  const transcript = asciiDigits(part !== "" && whole.includes(part) ? part : whole);
  if (!transcript) {
    return NextResponse.json({ lines: [], clarifications: [], removes_line_indexes: [], unavailable: [], pending: [] });
  }

  // Lines already on this order, and recent placed orders: the newest one of
  // each distributor is that distributor's last order.
  const [current, placed] = await Promise.all([
    db()
      .from("order_lines")
      .select(`${LINE_COLUMNS}, clarification, distributor_id`)
      .eq("order_id", orderId)
      .order("line_index"),
    db()
      .from("orders")
      .select(`id, distributor_id, order_lines(${LINE_COLUMNS}, line_index)`)
      .eq("shop_id", scope.shopId)
      .in("status", PLACED_STATUSES)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  if (current.error || placed.error) {
    console.error("parse: order context lookup failed");
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
  const currentRows = current.data as CurrentRow[];
  const currentLines = currentRows.map((row) => ({
    ...toOrderLine(row),
    // An open question, or no catalogue match: he may say this one again.
    unresolved: row.clarification !== null || row.catalogue_item_id === null,
  }));
  const seen = new Set<string>();
  const lastOrderLines = placed.data
    .filter((order) => {
      if (!order.distributor_id || seen.has(order.distributor_id)) return false;
      seen.add(order.distributor_id);
      return true;
    })
    .flatMap((order) =>
      ((order.order_lines ?? []) as (LineRow & { line_index: number })[])
        .sort((a, b) => a.line_index - b.line_index)
        .map(toOrderLine),
    );

  const apiKey = env().ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "parser_not_configured" }, { status: 503 });
  }

  // Catalogue candidates for each product phrase, from the shop's distributors.
  const distributorIds = scope.distributors.map((distributor) => distributor.id);
  const matchFn = supabaseMatchFn(db(), distributorIds, scope.shopId);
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
  const matchedLines = await matchUnresolved(checked, matchFn);
  // And a question about a product no catalogue has anything like cannot be answered.
  const inNoCatalogue = await askedButInNoCatalogue(matchedLines, matchFn);

  // Which distributor each line goes to, decided in code (lib/orders/route.ts).
  // A line none of them can supply now is left off and named in `unavailable`.
  let result;
  try {
    const routing = await routingFor(
      scope.shopId,
      scope.distributors,
      matchedLines.lines
        .map((line) => line.catalogue_item_id)
        .filter((id): id is string => id !== null),
    );
    result = routeParsed(matchedLines, {
      distributors: scope.distributors,
      offersFor: routing.offersFor,
      lastSupplierFor: routing.lastSupplierFor,
      labelFor: routing.labelFor,
      inNoCatalogue,
      currentDistributors: currentRows.map((row) => row.distributor_id),
    });
  } catch {
    console.error("parse: routing lookup failed");
    return NextResponse.json({ error: "server" }, { status: 500 });
  }

  const timing = await db()
    .from("utterances")
    .update({ parse_ms: parseMs })
    .eq("id", utteranceId);
  if (timing.error) console.error("parse: timing update failed", timing.error.code);

  return NextResponse.json(result);
}
