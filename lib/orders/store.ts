import "server-only";
import type { Delta, DraftLine, OrderView, ResolvedBy, SavedLine } from "@/domain/schema";
import { db } from "@/lib/db";
import { supabaseMatchFn } from "@/lib/match/matcher";
import {
  packAnswer,
  priceAnswer,
  quotableUnit,
  readPriceQuestion,
  type PriceAnswer,
  type QuestionKind,
} from "./price";
import {
  deltaVsLast,
  estimateTotal,
  lineTotal,
  looksLikeAnswer,
  pickUnique,
  quantityFromAnswer,
  sanitizeLines,
  spokenPhrase,
  type CatalogueInfo,
} from "./compute";

/**
 * Reading and saving a shop's orders. Every function takes the shop that is
 * asking, and an order that belongs to another shop is simply "not found".
 * Route handlers are the only callers.
 */

export class OrderError extends Error {
  constructor(
    readonly code:
      | "not_found"
      | "not_draft"
      | "not_ready" // empty, or a question is still open
      | "not_allowed"
      | "invalid_lines"
      | "invalid_line"
      | "server",
  ) {
    super(code);
    this.name = "OrderError";
  }
}

/** Orders the distributor has been given: they count as "the last order". */
export const PLACED_STATUSES = ["sent", "accepted", "dispatched", "delivered"] as const;

const LINE_COLUMNS =
  "line_index, raw_phrase, brand, item, variant, pack_size, quantity, unit, catalogue_item_id, confidence, clarification, resolved_by, delta_vs_last";

type LineRow = Omit<DraftLine, "confidence"> & {
  line_index: number;
  confidence: number | null;
  delta_vs_last: Delta | null;
};

const toDraft = (row: LineRow): DraftLine => ({
  raw_phrase: row.raw_phrase,
  brand: row.brand,
  item: row.item,
  variant: row.variant,
  pack_size: row.pack_size,
  quantity: row.quantity === null ? null : Number(row.quantity),
  unit: row.unit,
  catalogue_item_id: row.catalogue_item_id,
  confidence: row.confidence ?? 0,
  clarification: row.clarification,
  resolved_by: row.resolved_by,
});

type OrderContext = {
  id: string;
  status: OrderView["status"];
  shopId: string;
  createdAt: string;
  sentAt: string | null;
  updatedAt: string;
  distributorNote: string | null;
  distributorId: string;
  lines: DraftLine[];
  /** What each line was marked as when it was last saved. */
  storedDeltas: (Delta | null)[];
  /** Lines of the order before this one: the last one placed. */
  lastOrderLines: DraftLine[];
};

async function loadContext(shopId: string, orderId: string): Promise<OrderContext> {
  const order = await db()
    .from("orders")
    .select(
      `id, status, shop_id, created_at, sent_at, updated_at, distributor_note, shops!inner(distributor_id), order_lines(${LINE_COLUMNS})`,
    )
    .eq("id", orderId)
    .eq("shop_id", shopId)
    .maybeSingle();
  if (order.error) throw new OrderError("server");
  if (!order.data) throw new OrderError("not_found");

  const last = await db()
    .from("orders")
    .select(`id, order_lines(${LINE_COLUMNS})`)
    .eq("shop_id", shopId)
    .in("status", PLACED_STATUSES)
    .neq("id", orderId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (last.error) throw new OrderError("server");

  const sorted = (rows: unknown) =>
    ((rows ?? []) as LineRow[]).sort((a, b) => a.line_index - b.line_index);
  const own = sorted(order.data.order_lines);

  return {
    id: order.data.id,
    status: order.data.status,
    shopId,
    createdAt: order.data.created_at,
    sentAt: order.data.sent_at,
    updatedAt: order.data.updated_at,
    distributorNote: order.data.distributor_note,
    distributorId: (order.data.shops as unknown as { distributor_id: string }).distributor_id,
    lines: own.map(toDraft),
    storedDeltas: own.map((row) => row.delta_vs_last),
    lastOrderLines: sorted(last.data?.order_lines).map(toDraft),
  };
}

/** Catalogue rows for these ids, limited to one distributor's catalogue. */
async function catalogueFor(
  distributorId: string,
  ids: string[],
): Promise<Map<string, CatalogueInfo>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const { data, error } = await db()
    .from("catalogue_items")
    .select("id, name, variant, pack_size, unit, mrp, case_size")
    .eq("distributor_id", distributorId)
    .in("id", unique);
  if (error) throw new OrderError("server");
  return new Map(
    data.map((row) => [
      row.id,
      {
        id: row.id,
        label: [row.name, row.variant, row.pack_size].filter(Boolean).join(" "),
        mrp: row.mrp === null ? null : Number(row.mrp),
        case_size: row.case_size,
        pack_size: row.pack_size,
        unit: row.unit,
      },
    ]),
  );
}

function toView(
  context: OrderContext,
  lines: DraftLine[],
  catalogue: Map<string, CatalogueInfo>,
): OrderView {
  // A draft is compared with the last order as it stands now. A placed order
  // keeps the comparison it was saved with, since "the last order" has moved on.
  const live = context.status === "draft";
  const saved: SavedLine[] = lines.map((line, index) => {
    const info = catalogue.get(line.catalogue_item_id ?? "");
    return {
      ...line,
      delta_vs_last: live
        ? deltaVsLast(line, context.lastOrderLines, catalogue)
        : (context.storedDeltas[index] ?? null),
      label: info?.label ?? null,
      line_total: lineTotal(line, info),
    };
  });
  return {
    id: context.id,
    status: context.status,
    created_at: context.createdAt,
    sent_at: context.sentAt,
    updated_at: context.updatedAt,
    distributor_note: context.distributorNote,
    estimated_total: estimateTotal(lines, catalogue),
    lines: saved,
  };
}

const idsOf = (lines: { catalogue_item_id?: unknown }[]) =>
  lines
    .map((line) => line.catalogue_item_id)
    .filter((id): id is string => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id));

export async function getOrder(shopId: string, orderId: string): Promise<OrderView> {
  const context = await loadContext(shopId, orderId);
  // A cancelled order is kept only for its history; to the shop it is gone.
  if (context.status === "cancelled") throw new OrderError("not_found");
  const catalogue = await catalogueFor(context.distributorId, idsOf(context.lines));
  return toView(context, context.lines, catalogue);
}

async function persist(context: OrderContext, rawLines: unknown): Promise<OrderView> {
  if (context.status !== "draft") throw new OrderError("not_draft");
  if (!Array.isArray(rawLines)) throw new OrderError("invalid_lines");

  const catalogue = await catalogueFor(context.distributorId, idsOf(rawLines));
  const lines = sanitizeLines(rawLines, new Set(catalogue.keys()));
  if (!lines) throw new OrderError("invalid_lines");

  const view = toView(context, lines, catalogue);
  const { error } = await db().rpc("replace_order_lines", {
    p_order_id: context.id,
    p_lines: view.lines.map((line) => ({
      raw_phrase: line.raw_phrase,
      brand: line.brand,
      item: line.item,
      variant: line.variant,
      pack_size: line.pack_size,
      quantity: line.quantity,
      unit: line.unit,
      catalogue_item_id: line.catalogue_item_id,
      confidence: line.confidence,
      clarification: line.clarification,
      resolved_by: line.resolved_by,
      delta_vs_last: line.delta_vs_last,
    })),
    p_estimated_total: view.estimated_total,
  });
  if (error) {
    console.error("orders: save failed", error.code);
    throw new OrderError(error.code === "P0002" ? "not_draft" : "server");
  }
  return view;
}

/** Replaces the order's lines with what the phone sent, after checking them. */
export async function saveLines(
  shopId: string,
  orderId: string,
  rawLines: unknown,
): Promise<OrderView> {
  return persist(await loadContext(shopId, orderId), rawLines);
}

export type ResolveResult = {
  /** False when the answer did not settle the question; nothing was changed. */
  resolved: boolean;
  alias_added: boolean;
  order: OrderView;
};

/** Remembers how this shop says a product. Never fails the caller. */
async function rememberAlias(shopId: string, itemId: string, alias: string): Promise<boolean> {
  const existing = await db()
    .from("catalogue_aliases")
    .select("id")
    .eq("catalogue_item_id", itemId)
    .eq("alias", alias)
    .eq("shop_id", shopId)
    .maybeSingle();
  if (existing.error) return false;
  if (existing.data) return true;
  const inserted = await db()
    .from("catalogue_aliases")
    .insert({ catalogue_item_id: itemId, alias, source: "clarification", shop_id: shopId });
  if (inserted.error) console.error("orders: alias insert failed", inserted.error.code);
  return !inserted.error;
}

/**
 * Applies an answer to one line's open question.
 * - A number answers "how many?".
 * - Anything else is matched against the catalogue together with the line's
 *   own words; it resolves the line only if exactly one product now fits.
 * A resolved match is remembered as this shop's word for the product, so the
 * question is not asked again.
 */
export async function resolveLine(
  shopId: string,
  orderId: string,
  lineIndex: number,
  answer: string,
  source: Exclude<ResolvedBy, "auto">,
): Promise<ResolveResult> {
  const context = await loadContext(shopId, orderId);
  const line = context.lines[lineIndex];
  if (!line || !line.clarification) throw new OrderError("invalid_line");

  const unresolved = async (): Promise<ResolveResult> => ({
    resolved: false,
    alias_added: false,
    order: toView(
      context,
      context.lines,
      await catalogueFor(context.distributorId, idsOf(context.lines)),
    ),
  });

  const text = answer.trim().slice(0, 200);
  // A long spoken reply is a new order line, not an answer. A tap is always an answer.
  if (text === "" || (source === "voice" && !looksLikeAnswer(text))) return unresolved();

  const next: DraftLine = { ...line };
  let changed = false;
  let aliasFor: string | null = null;

  // A count only answers "how many?". Otherwise the words say which product,
  // even when they contain a number ("70 g", "1 kg").
  const quantity = next.quantity === null ? quantityFromAnswer(text) : null;
  if (quantity !== null) {
    next.quantity = quantity;
    changed = true;
  } else if (next.catalogue_item_id === null) {
    const phrase = `${spokenPhrase(line)} ${text.toLowerCase()}`;
    let candidates;
    try {
      candidates = await supabaseMatchFn(db(), context.distributorId, shopId)(phrase);
    } catch {
      throw new OrderError("server");
    }
    const match = pickUnique(candidates);
    if (match) {
      next.catalogue_item_id = match.catalogue_item_id;
      aliasFor = match.catalogue_item_id;
      changed = true;
    }
  }
  if (!changed) return unresolved();

  // One thing may still be missing: ask for it next.
  if (next.quantity === null) {
    next.clarification = { question_hi: `${next.item} कितने ${next.unit}?`, options: [] };
    next.resolved_by = null;
  } else {
    next.clarification = null;
    next.resolved_by = source;
    next.confidence = 1; // he told us himself
  }

  const lines = context.lines.map((existing, index) => (index === lineIndex ? next : existing));
  const order = await persist(context, lines);
  const aliasAdded = aliasFor ? await rememberAlias(shopId, aliasFor, spokenPhrase(line)) : false;

  return { resolved: true, alias_added: aliasAdded, order };
}

/**
 * Answers a spoken question about price or carton size from the catalogue.
 * If the question names a product, that product is used; otherwise the answer
 * is about the last matched line on the order ("यह कितने का है?").
 * Returns null when it cannot tell which product is meant.
 */
export async function answerQuestion(
  shopId: string,
  orderId: string,
  transcript: string,
  kind: QuestionKind,
): Promise<PriceAnswer | null> {
  const context = await loadContext(shopId, orderId);
  const question = readPriceQuestion(transcript);
  const lastMatched = [...context.lines].reverse().find((line) => line.catalogue_item_id);

  let itemId: string | null = null;
  let orderedUnit = lastMatched?.unit ?? null;

  if (question.productPhrase) {
    let candidates;
    try {
      candidates = await supabaseMatchFn(
        db(),
        context.distributorId,
        shopId,
      )(question.productPhrase);
    } catch {
      throw new OrderError("server");
    }
    // Prefer a product already on the order: "Surf का दाम" means the Surf he ordered.
    const onOrder = candidates.find((candidate) =>
      context.lines.some((line) => line.catalogue_item_id === candidate.catalogue_item_id),
    );
    // A question changes nothing, so a looser match is safe here than for an order line.
    const chosen = onOrder ?? pickUnique(candidates, 0.4);
    if (!chosen) return null;
    itemId = chosen.catalogue_item_id;
    orderedUnit =
      context.lines.find((line) => line.catalogue_item_id === itemId)?.unit ?? null;
  } else {
    itemId = lastMatched?.catalogue_item_id ?? null;
  }
  if (!itemId) return null;

  const info = (await catalogueFor(context.distributorId, [itemId])).get(itemId);
  if (!info) return null;
  if (kind === "pack") return packAnswer(info, question.unit);
  return priceAnswer(info, quotableUnit(info, question.unit, orderedUnit));
}

// --- Order life cycle ------------------------------------------------------

/** The shop's open draft, created if there is none. One draft is open at a time. */
export async function ensureDraft(shopId: string): Promise<string> {
  const existing = await db()
    .from("orders")
    .select("id")
    .eq("shop_id", shopId)
    .eq("status", "draft")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existing.error) throw new OrderError("server");
  if (existing.data) return existing.data.id;

  const created = await db()
    .from("orders")
    .insert({ shop_id: shopId, status: "draft" })
    .select("id")
    .single();
  if (created.error) throw new OrderError("server");
  return created.data.id;
}

/**
 * Places the order with the distributor: draft -> sent, in one conditional
 * update so two taps cannot send it twice. From this moment it is in the
 * distributor's inbox. Refused while it is empty or a question is open.
 */
export async function placeOrder(shopId: string, orderId: string): Promise<OrderView> {
  const order = await getOrder(shopId, orderId);
  if (order.status !== "draft") throw new OrderError("not_draft");
  if (order.lines.length === 0 || order.lines.some((line) => line.clarification)) {
    throw new OrderError("not_ready");
  }
  const now = new Date().toISOString();
  const updated = await db()
    .from("orders")
    .update({ status: "sent", sent_at: now, updated_at: now })
    .eq("id", orderId)
    .eq("shop_id", shopId)
    .eq("status", "draft")
    .select("id");
  if (updated.error) throw new OrderError("server");
  if (updated.data.length === 0) throw new OrderError("not_draft");
  return { ...order, status: "sent", sent_at: now, updated_at: now };
}

/**
 * Takes back an order the distributor has not acted on yet: sent -> cancelled.
 * The row stays, so what was heard and how long it took is kept. Once the
 * distributor has accepted, the shop can no longer cancel from here.
 */
export async function cancelSentOrder(shopId: string, orderId: string): Promise<void> {
  const cancelled = await db()
    .from("orders")
    .update({ status: "cancelled", updated_at: new Date().toISOString() })
    .eq("id", orderId)
    .eq("shop_id", shopId)
    .eq("status", "sent")
    .select("id");
  if (cancelled.error) throw new OrderError("server");
  if (cancelled.data.length === 0) throw new OrderError("not_allowed");
}

/** Copies a past order's lines into the open draft, replacing what is there. */
export async function repeatOrder(shopId: string, orderId: string): Promise<OrderView> {
  const source = await loadContext(shopId, orderId);
  if (source.lines.length === 0 || source.status === "cancelled") throw new OrderError("not_ready");
  const draft = await loadContext(shopId, await ensureDraft(shopId));
  if (draft.id === source.id) return getOrder(shopId, draft.id);
  return persist(
    draft,
    source.lines.map((line) => ({ ...line, clarification: null, resolved_by: "auto" })),
  );
}
