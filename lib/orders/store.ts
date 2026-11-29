import "server-only";
import type {
  Delta,
  Distributor,
  DraftLine,
  OrderView,
  ResolvedBy,
  SavedLine,
} from "@/domain/schema";
import { asciiDigits, distributorNamed, isConfirmPhrase, isRemovePhrase } from "@/domain/speech";
import { db } from "@/lib/db";
import { supabaseMatchFn } from "@/lib/match/matcher";
import { PACK_UNITS, packLabel, packOf, packsIn, samePack, type Pack } from "@/lib/match/phrases";
import { listShopDistributors } from "@/lib/shop/distributors";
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
import { distributorQuestion, itemName, routeLine, unavailableQuestion, type Offer } from "./route";

/**
 * Reading and saving a shop's orders. Every function takes the shop that is
 * asking, and an order that belongs to another shop is simply "not found".
 * Route handlers are the only callers.
 *
 * The open draft is the whole spoken list, across the shop's distributors:
 * each line carries its distributor. Sending splits it into one placed order
 * per distributor, each in that distributor's inbox.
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
  "line_index, raw_phrase, brand, item, variant, pack_size, quantity, unit, catalogue_item_id, distributor_id, confidence, clarification, resolved_by, delta_vs_last";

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
  distributor_id: row.distributor_id ?? null,
});

const sortedLines = (rows: unknown) =>
  ((rows ?? []) as LineRow[]).sort((a, b) => a.line_index - b.line_index);

type OrderContext = {
  id: string;
  status: OrderView["status"];
  shopId: string;
  createdAt: string;
  sentAt: string | null;
  updatedAt: string;
  distributorNote: string | null;
  /** Whose inbox a placed order is in; null for the draft. */
  orderDistributorId: string | null;
  /** The shop's distributors, in the shop's order. */
  distributors: Distributor[];
  lines: DraftLine[];
  /** What each line was marked as when it was last saved. */
  storedDeltas: (Delta | null)[];
  /** Each distributor's last placed order before this one. */
  lastOrders: Map<string, DraftLine[]>;
};

const distributorIds = (context: Pick<OrderContext, "distributors">) =>
  context.distributors.map((distributor) => distributor.id);

async function shopDistributorsOrFail(shopId: string): Promise<Distributor[]> {
  try {
    return await listShopDistributors(shopId);
  } catch {
    throw new OrderError("server");
  }
}

async function loadContext(shopId: string, orderId: string): Promise<OrderContext> {
  const [order, distributors, placed] = await Promise.all([
    db()
      .from("orders")
      .select(
        `id, status, shop_id, distributor_id, created_at, sent_at, updated_at, distributor_note, order_lines(${LINE_COLUMNS})`,
      )
      .eq("id", orderId)
      .eq("shop_id", shopId)
      .maybeSingle(),
    shopDistributorsOrFail(shopId),
    // Recent placed orders: the newest one of each distributor is its last order.
    db()
      .from("orders")
      .select(`id, distributor_id, order_lines(${LINE_COLUMNS})`)
      .eq("shop_id", shopId)
      .in("status", PLACED_STATUSES)
      .neq("id", orderId)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  if (order.error || placed.error) throw new OrderError("server");
  if (!order.data) throw new OrderError("not_found");

  const lastOrders = new Map<string, DraftLine[]>();
  for (const row of placed.data) {
    if (!row.distributor_id || lastOrders.has(row.distributor_id)) continue;
    lastOrders.set(row.distributor_id, sortedLines(row.order_lines).map(toDraft));
  }
  const own = sortedLines(order.data.order_lines);

  return {
    id: order.data.id,
    status: order.data.status,
    shopId,
    createdAt: order.data.created_at,
    sentAt: order.data.sent_at,
    updatedAt: order.data.updated_at,
    distributorNote: order.data.distributor_note,
    orderDistributorId: order.data.distributor_id,
    distributors,
    lines: own.map(toDraft),
    storedDeltas: own.map((row) => row.delta_vs_last),
    lastOrders,
  };
}

/** Catalogue rows for these ids, limited to the given distributors' catalogues. */
async function catalogueFor(
  distributors: string[],
  ids: string[],
): Promise<Map<string, CatalogueInfo>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0 || distributors.length === 0) return new Map();
  const { data, error } = await db()
    .from("catalogue_items")
    .select("id, name, variant, pack_size, unit, mrp, case_size, distributor_id, product_key, in_stock")
    .in("distributor_id", distributors)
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
        distributor_id: row.distributor_id,
        product_key: row.product_key,
        in_stock: row.in_stock,
      },
    ]),
  );
}

/**
 * For each catalogue row: every row of the same product among these
 * distributors, so routing can see who stocks it and who has it in stock
 * now. A row with no product key is a product only its own distributor has.
 */
async function offersFor(
  distributors: string[],
  catalogue: ReadonlyMap<string, CatalogueInfo>,
): Promise<Map<string, Offer[]>> {
  const offers = new Map<string, Offer[]>();
  for (const [id, info] of catalogue) {
    offers.set(
      id,
      info.distributor_id
        ? [{ distributor_id: info.distributor_id, catalogue_item_id: id, in_stock: info.in_stock !== false }]
        : [],
    );
  }
  const keys = [
    ...new Set([...catalogue.values()].map((info) => info.product_key).filter((key): key is string => !!key)),
  ];
  if (keys.length === 0 || distributors.length === 0) return offers;

  const { data, error } = await db()
    .from("catalogue_items")
    .select("id, distributor_id, product_key, in_stock")
    .in("distributor_id", distributors)
    .in("product_key", keys);
  if (error) throw new OrderError("server");
  for (const [id, info] of catalogue) {
    if (!info.product_key) continue;
    offers.set(
      id,
      data
        .filter((row) => row.product_key === info.product_key)
        .map((row) => ({ distributor_id: row.distributor_id, catalogue_item_id: row.id, in_stock: row.in_stock })),
    );
  }
  return offers;
}

/** Product key (or catalogue id) -> the distributor that last supplied it to this shop. */
async function lastSuppliers(shopId: string): Promise<Map<string, string>> {
  const { data, error } = await db()
    .from("orders")
    .select("distributor_id, created_at, order_lines(catalogue_item_id, catalogue_items(product_key))")
    .eq("shop_id", shopId)
    .in("status", PLACED_STATUSES)
    .not("distributor_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new OrderError("server");
  const suppliers = new Map<string, string>();
  for (const order of data) {
    for (const line of order.order_lines as unknown as {
      catalogue_item_id: string | null;
      catalogue_items: { product_key: string | null } | null;
    }[]) {
      const key = line.catalogue_items?.product_key ?? line.catalogue_item_id;
      if (key && !suppliers.has(key)) suppliers.set(key, order.distributor_id as string);
    }
  }
  return suppliers;
}

export type Routing = {
  offersFor: (catalogueItemId: string) => Offer[];
  lastSupplierFor: (catalogueItemId: string) => string | null;
  labelFor: (catalogueItemId: string) => string | null;
};

/** What routing needs to know about these catalogue rows, for one shop. */
export async function routingFor(
  shopId: string,
  distributors: Distributor[],
  catalogueItemIds: string[],
): Promise<Routing> {
  const ids = distributors.map((distributor) => distributor.id);
  const catalogue = await catalogueFor(ids, catalogueItemIds);
  const [offers, suppliers] = await Promise.all([offersFor(ids, catalogue), lastSuppliers(shopId)]);
  return {
    offersFor: (id) => offers.get(id) ?? [],
    lastSupplierFor: (id) => suppliers.get(catalogue.get(id)?.product_key ?? id) ?? null,
    labelFor: (id) => catalogue.get(id)?.label ?? null,
  };
}

function toView(
  context: OrderContext,
  lines: DraftLine[],
  catalogue: Map<string, CatalogueInfo>,
): OrderView {
  // A draft is compared with each distributor's last order as it stands now.
  // A placed order keeps the comparison it was saved with.
  const live = context.status === "draft";
  const saved: SavedLine[] = lines.map((line, index) => {
    const info = catalogue.get(line.catalogue_item_id ?? "");
    const last = line.distributor_id ? (context.lastOrders.get(line.distributor_id) ?? []) : null;
    return {
      ...line,
      delta_vs_last: live
        ? last
          ? deltaVsLast(line, last, catalogue)
          : null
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
    distributor_id: context.orderDistributorId,
    distributors: context.distributors,
  };
}

const idsOf = (lines: { catalogue_item_id?: unknown }[]) =>
  lines
    .map((line) => line.catalogue_item_id)
    .filter((id): id is string => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id));

/** Catalogue ids on the order and on the last orders it is compared with. */
const contextIds = (context: OrderContext, lines: { catalogue_item_id?: unknown }[]) => [
  ...idsOf(lines),
  ...idsOf([...context.lastOrders.values()].flat()),
];

export async function getOrder(shopId: string, orderId: string): Promise<OrderView> {
  const context = await loadContext(shopId, orderId);
  // A cancelled order is kept only for its history; to the shop it is gone.
  if (context.status === "cancelled") throw new OrderError("not_found");
  const catalogue = await catalogueFor(distributorIds(context), contextIds(context, context.lines));
  return toView(context, context.lines, catalogue);
}

/** A saved line as the database functions take it. */
const lineRow = (line: SavedLine) => ({
  raw_phrase: line.raw_phrase,
  brand: line.brand,
  item: line.item,
  variant: line.variant,
  pack_size: line.pack_size,
  quantity: line.quantity,
  unit: line.unit,
  catalogue_item_id: line.catalogue_item_id,
  distributor_id: line.distributor_id,
  confidence: line.confidence,
  clarification: line.clarification,
  resolved_by: line.resolved_by,
  delta_vs_last: line.delta_vs_last,
});

/**
 * "Gupta se mangao": a line sent with another distributor than its catalogue
 * row's takes that distributor's row for the same product, if it has it in
 * stock. Otherwise the line keeps its row, and with it its distributor.
 */
async function applyMoves(
  rawLines: unknown[],
  distributors: string[],
  catalogue: Map<string, CatalogueInfo>,
): Promise<unknown[]> {
  const wantsMove = (value: unknown) => {
    if (typeof value !== "object" || value === null) return false;
    const raw = value as { catalogue_item_id?: unknown; distributor_id?: unknown };
    const info = typeof raw.catalogue_item_id === "string" ? catalogue.get(raw.catalogue_item_id) : undefined;
    return !!info && typeof raw.distributor_id === "string" && raw.distributor_id !== info.distributor_id;
  };
  if (!rawLines.some(wantsMove)) return rawLines;

  const offers = await offersFor(distributors, catalogue);
  const moved: string[] = [];
  const lines = rawLines.map((value) => {
    if (!wantsMove(value)) return value;
    const raw = value as { catalogue_item_id: string; distributor_id: string };
    const offer = offers
      .get(raw.catalogue_item_id)
      ?.find((entry) => entry.distributor_id === raw.distributor_id && entry.in_stock);
    if (!offer) return value;
    moved.push(offer.catalogue_item_id);
    return { ...raw, catalogue_item_id: offer.catalogue_item_id };
  });
  for (const [id, info] of await catalogueFor(distributors, moved)) catalogue.set(id, info);
  return lines;
}

/**
 * A line with neither a distributor nor an open question is routed here: say
 * a count was tapped in while "किससे मंगाएं?" was still to come. So the rules
 * of lib/orders/route.ts hold however a line was changed: it is assigned to a
 * distributor or the shop is asked. A line no distributor can supply any more
 * is asked about too ("हटा दें?"), so it never drops off the order unseen.
 */
async function routeWaiting(
  context: OrderContext,
  lines: DraftLine[],
  catalogue: Map<string, CatalogueInfo>,
): Promise<DraftLine[]> {
  const waiting = lines.filter((line) => line.distributor_id === null && !line.clarification);
  if (waiting.length === 0) return lines;
  const ids = distributorIds(context);
  const routing = await routingFor(context.shopId, context.distributors, idsOf(waiting));
  const added: string[] = [];
  const routed = lines.map((line): DraftLine => {
    if (line.distributor_id !== null || line.clarification) return line;
    const itemId = line.catalogue_item_id;
    const route = routeLine({
      offers: itemId ? routing.offersFor(itemId) : [],
      shopDistributors: ids,
      lastSupplier: itemId ? routing.lastSupplierFor(itemId) : null,
      current: null,
    });
    if (route.kind === "assigned") {
      if (!catalogue.has(route.catalogue_item_id)) added.push(route.catalogue_item_id);
      return { ...line, distributor_id: route.distributor_id, catalogue_item_id: route.catalogue_item_id };
    }
    if (route.kind === "unavailable") {
      return { ...line, clarification: unavailableQuestion(line.item), resolved_by: null };
    }
    return {
      ...line,
      clarification: distributorQuestion(
        line.item,
        context.distributors.filter((distributor) => route.distributor_ids.includes(distributor.id)),
      ),
      resolved_by: null,
    };
  });
  for (const [id, info] of await catalogueFor(ids, added)) catalogue.set(id, info);
  return routed;
}

async function persist(context: OrderContext, rawLines: unknown): Promise<OrderView> {
  if (context.status !== "draft") throw new OrderError("not_draft");
  if (!Array.isArray(rawLines)) throw new OrderError("invalid_lines");

  const ids = distributorIds(context);
  const catalogue = await catalogueFor(ids, contextIds(context, rawLines));
  const requested = await applyMoves(rawLines, ids, catalogue);
  const sanitized = sanitizeLines(requested, new Set(catalogue.keys()), {
    of: (id) => catalogue.get(id)?.distributor_id,
    allowed: new Set(ids),
  });
  if (!sanitized) throw new OrderError("invalid_lines");
  const lines = await routeWaiting(context, sanitized, catalogue);

  const view = toView(context, lines, catalogue);
  const { error } = await db().rpc("replace_order_lines", {
    p_order_id: context.id,
    p_lines: view.lines.map(lineRow),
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
  /** Items the answer took off because no distributor can supply them now. */
  unavailable: string[];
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
 * The row of one product in the pack he named: "1 kg" for Surf Excel Matic.
 * A line already matched keeps its product and changes pack. A line not
 * matched yet is looked up by its own words, and the pack picks among the
 * products found. Null unless exactly one product fits.
 */
async function rowWithPack(
  distributors: string[],
  shopId: string,
  line: DraftLine,
  pack: Pack,
): Promise<string | null> {
  if (line.catalogue_item_id) {
    const current = await db()
      .from("catalogue_items")
      .select("name, brand, variant")
      .eq("id", line.catalogue_item_id)
      .maybeSingle();
    if (current.error) throw new OrderError("server");
    if (current.data) {
      let query = db()
        .from("catalogue_items")
        .select("id, pack_size, product_key")
        .in("distributor_id", distributors)
        .eq("name", current.data.name);
      query = current.data.brand === null ? query.is("brand", null) : query.eq("brand", current.data.brand);
      query = current.data.variant === null ? query.is("variant", null) : query.eq("variant", current.data.variant);
      const { data, error } = await query;
      if (error) throw new OrderError("server");
      const fits = data.filter((row) => samePack(packOf(row.pack_size ?? ""), pack));
      // Two distributors' rows of one product are one product; routing picks the row.
      if (new Set(fits.map((row) => row.product_key ?? row.id)).size === 1) return fits[0].id;
    }
  }
  const words = [...new Set(productWordsOf(line))].join(" ");
  let candidates;
  try {
    candidates = await supabaseMatchFn(db(), distributors, shopId)(`${words} ${packLabel(pack)}`);
  } catch {
    throw new OrderError("server");
  }
  const fits = candidates
    .filter((candidate) => samePack(packOf(candidate.label), pack))
    .sort((a, b) => b.score - a.score);
  const [top, second] = fits;
  if (!top || top.score < 0.3 || (second && top.score - second.score < 0.05)) return null;
  return top.catalogue_item_id;
}

/** The words a line was ordered by: brand, item and variant, lowercased. */
const productWordsOf = (line: Pick<DraftLine, "brand" | "item" | "variant">) =>
  [line.brand, line.item, line.variant].filter(Boolean).join(" ").toLowerCase().split(/\s+/).filter(Boolean);

// Words an answer about packs may hold besides the packs and the product's own name.
const ANSWER_FILLERS = new Set([
  "वाला", "वाले", "वाली", "wala", "wale", "wali", "का", "की", "के", "ka", "ki", "ke", "और", "aur", "and", "plus",
  "चाहिए", "चाहिये", "chahiye", "pack", "packet", "packets", "पैकेट", "piece", "पीस", "carton", "कार्टन",
  "दोनों", "dono", "both", "भी", "bhi", "एक", "ek", "one", "दो", "do", "two", "तीन", "teen", "दे", "de", "हाँ", "हां",
  "haan", "जी", "ji", "ok", "okay", "सिर्फ", "sirf", "है", "हैं", "hai", "hain", "मुझे", "mujhe",
]);

/**
 * A longer spoken answer counts only if it is about this line: besides packs,
 * numbers and small words, it may name nothing but the line's own product.
 * "एक 70 ग्राम वाला और एक 280 ग्राम वाला" fits a Maggi line; "Surf 1 kg aur
 * Maggi 70 g" does not.
 */
function aboutThisLine(text: string, line: DraftLine): boolean {
  const own = new Set([...productWordsOf(line), ...line.raw_phrase.toLowerCase().split(/\s+/)]);
  const words = text
    .toLowerCase()
    .replace(/(\d)(?=[a-zऀ-ॿ])/g, "$1 ")
    .split(/[\s,।.?!]+/)
    .filter(Boolean);
  return words.every(
    (word) => /^\d+(?:\.\d+)?$/.test(word) || word in PACK_UNITS || ANSWER_FILLERS.has(word) || own.has(word),
  );
}

/**
 * One thing may still be missing from a line: ask for it next, the count
 * first, then the distributor. False when no distributor can supply the line
 * now, because no catalogue has it or everyone who does is out of stock:
 * then nothing is asked, and the caller takes the line off.
 */
async function askWhatIsMissing(
  shopId: string,
  context: OrderContext,
  next: DraftLine,
  source: Exclude<ResolvedBy, "auto">,
): Promise<boolean> {
  let choices: Distributor[] = [];
  if (next.distributor_id === null) {
    const offered = next.catalogue_item_id
      ? (await routingFor(shopId, context.distributors, [next.catalogue_item_id]))
          .offersFor(next.catalogue_item_id)
          .filter((offer) => offer.in_stock)
          .map((offer) => offer.distributor_id)
      : [];
    choices = context.distributors.filter((distributor) => offered.includes(distributor.id));
    if (choices.length === 0) return false;
  }
  if (next.quantity === null) {
    next.clarification = { question_hi: `${next.item} कितने ${next.unit}?`, options: [] };
    next.resolved_by = null;
  } else if (next.distributor_id === null) {
    next.clarification = distributorQuestion(next.item, choices);
    next.resolved_by = null;
  } else {
    next.clarification = null;
    next.resolved_by = source;
    next.confidence = 1; // he told us himself
  }
  return true;
}

/**
 * Gives a line the product it is now known to be, and routes it, keeping a
 * distributor already chosen while that one has it in stock. False when no
 * distributor can supply it now.
 */
async function matchAndRoute(
  shopId: string,
  context: OrderContext,
  next: DraftLine,
  catalogueItemId: string,
  current: string | null,
): Promise<boolean> {
  const routing = await routingFor(shopId, context.distributors, [catalogueItemId]);
  const route = routeLine({
    offers: routing.offersFor(catalogueItemId),
    shopDistributors: distributorIds(context),
    lastSupplier: routing.lastSupplierFor(catalogueItemId),
    current,
  });
  next.catalogue_item_id = route.kind === "assigned" ? route.catalogue_item_id : catalogueItemId;
  next.distributor_id = route.kind === "assigned" ? route.distributor_id : null;
  return route.kind !== "unavailable";
}

/**
 * "एक 70 ग्राम वाला और एक 280 ग्राम वाला" for "Maggi के 2 packet": one line
 * per pack, with the counts he said, or else the line's count shared out
 * evenly. Null unless every pack is found, each a different product. A pack
 * no distributor can supply now comes back apart, to be taken off.
 */
async function splitByPack(
  shopId: string,
  context: OrderContext,
  line: DraftLine,
  packs: { count: number | null; pack: Pack }[],
  source: Exclude<ResolvedBy, "auto">,
): Promise<{ parts: DraftLine[]; unavailable: DraftLine[] } | null> {
  const ids = distributorIds(context);
  const rows: string[] = [];
  for (const { pack } of packs) {
    const row = await rowWithPack(ids, shopId, line, pack);
    if (!row || rows.includes(row)) return null;
    rows.push(row);
  }
  const share = line.quantity !== null && line.quantity % packs.length === 0 ? line.quantity / packs.length : null;
  const parts: DraftLine[] = [];
  const unavailable: DraftLine[] = [];
  for (const [index, row] of rows.entries()) {
    const part: DraftLine = { ...line, pack_size: null, quantity: packs[index].count ?? share };
    const available =
      (await matchAndRoute(shopId, context, part, row, line.distributor_id)) &&
      (await askWhatIsMissing(shopId, context, part, source));
    (available ? parts : unavailable).push(part);
  }
  return { parts, unavailable };
}

/**
 * Applies an answer to one line's open question.
 * - A distributor question is answered by a distributor's name, or by
 *   "हटा दो", which takes the line off.
 * - "… अभी available नहीं है। हटा दें?" is answered by "हटा दो" or "हाँ".
 * - A number answers "how many?".
 * - A pack size ("1 kg") picks that pack of the product; two or more packs
 *   ("एक 70 ग्राम वाला और एक 280 ग्राम वाला") make one line per pack.
 * - Anything else is matched against the catalogue together with the line's
 *   own words; it resolves the line only if exactly one product now fits.
 * A resolved match is remembered as this shop's word for the product, so the
 * question is not asked again. Whatever is still missing is asked next:
 * the count first, then the distributor. A line no distributor can supply
 * now is taken off instead, and named in `unavailable` for the shop.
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
  const ids = distributorIds(context);

  const unresolved = async (): Promise<ResolveResult> => ({
    resolved: false,
    alias_added: false,
    order: toView(
      context,
      context.lines,
      await catalogueFor(ids, contextIds(context, context.lines)),
    ),
    unavailable: [],
  });
  const replaceWith = async (
    replacement: DraftLine[],
    aliasFor: string | null = null,
    unavailable: string[] = [],
  ): Promise<ResolveResult> => {
    const lines = [...context.lines.slice(0, lineIndex), ...replacement, ...context.lines.slice(lineIndex + 1)];
    const order = await persist(context, lines);
    const aliasAdded = aliasFor ? await rememberAlias(shopId, aliasFor, spokenPhrase(line)) : false;
    return { resolved: true, alias_added: aliasAdded, order, unavailable };
  };
  // A line taken off as not available is named as the catalogue writes it, when it is in one.
  const nameOf = async (part: DraftLine): Promise<string> =>
    (part.catalogue_item_id
      ? (await catalogueFor(ids, [part.catalogue_item_id])).get(part.catalogue_item_id)?.label
      : null) ?? itemName(part);

  const text = asciiDigits(answer.trim()).slice(0, 200);
  if (text === "") return unresolved();
  if (line.clarification.kind === "unavailable") {
    return isRemovePhrase(text) || isConfirmPhrase(text) ? replaceWith([]) : unresolved();
  }
  const asksDistributor = line.clarification.kind === "distributor";
  const packs = asksDistributor ? [] : packsIn(text);
  // A long spoken reply is a new order line, not an answer, unless it only
  // says packs of this line's product. A tap is always an answer.
  if (source === "voice" && !looksLikeAnswer(text) && !(packs.length > 0 && aboutThisLine(text, line))) {
    return unresolved();
  }

  if (asksDistributor) {
    // "हटा दो": an item he would rather drop.
    if (isRemovePhrase(text)) return replaceWith([]);
    const target = distributorNamed(text, context.distributors);
    if (!target) return unresolved();
    const next: DraftLine = { ...line, distributor_id: target.id };
    if (line.catalogue_item_id) {
      const catalogue = await catalogueFor(ids, [line.catalogue_item_id]);
      const offer = (await offersFor(ids, catalogue))
        .get(line.catalogue_item_id)
        ?.find((entry) => entry.distributor_id === target.id && entry.in_stock);
      if (!offer) return unresolved(); // that distributor does not have it in stock
      next.catalogue_item_id = offer.catalogue_item_id;
    }
    await askWhatIsMissing(shopId, context, next, source);
    return replaceWith([next]);
  }

  // Two packs or more: one line per pack.
  if (packs.length > 1) {
    if (source === "voice" && !aboutThisLine(text, line)) return unresolved();
    const split = await splitByPack(shopId, context, line, packs, source);
    if (!split) return unresolved();
    return replaceWith(split.parts, null, await Promise.all(split.unavailable.map(nameOf)));
  }

  const next: DraftLine = { ...line };
  // A count only answers "how many?". Otherwise the words say which product,
  // even when they contain a number ("70 g", "1 kg").
  const quantity = next.quantity === null ? quantityFromAnswer(text) : null;
  if (quantity !== null) {
    next.quantity = quantity;
    if (!(await askWhatIsMissing(shopId, context, next, source))) {
      return replaceWith([], null, [await nameOf(next)]);
    }
    return replaceWith([next]);
  }
  // Which product, or which pack. A line the model matched but still asked
  // about ("कौन सा pack?") is matched again with the answer too.
  if (next.catalogue_item_id !== null && next.quantity === null) return unresolved();
  let chosen: string | null = null;
  if (packs.length === 1) chosen = await rowWithPack(ids, shopId, line, packs[0].pack);
  if (!chosen) {
    let candidates;
    try {
      candidates = await supabaseMatchFn(db(), ids, shopId)(`${spokenPhrase(line)} ${text.toLowerCase()}`);
    } catch {
      throw new OrderError("server");
    }
    chosen = pickUnique(candidates)?.catalogue_item_id ?? null;
  }
  if (!chosen) return unresolved();
  const available =
    (await matchAndRoute(shopId, context, next, chosen, line.distributor_id)) &&
    (await askWhatIsMissing(shopId, context, next, source));
  // His word for the product is worth keeping even while it is out of stock.
  return available ? replaceWith([next], chosen) : replaceWith([], chosen, [await nameOf(next)]);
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
  const ids = distributorIds(context);
  const question = readPriceQuestion(transcript);
  const lastMatched = [...context.lines].reverse().find((line) => line.catalogue_item_id);

  let itemId: string | null = null;
  let orderedUnit = lastMatched?.unit ?? null;

  if (question.productPhrase) {
    let candidates;
    try {
      candidates = await supabaseMatchFn(db(), ids, shopId)(question.productPhrase);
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

  const info = (await catalogueFor(ids, [itemId])).get(itemId);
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

export type SendResult = {
  /** One placed order per distributor, in the shop's order of distributors. */
  sent: OrderView[];
  /** The draft, holding whatever was not sent. */
  draft: OrderView;
};

/**
 * Places the draft with its distributors: one order each, all in one
 * transaction, so a tap twice or a dropped connection cannot send part of it
 * twice. From that moment each order is in its distributor's inbox.
 *
 * With `onlyDistributorId` ("sirf Sharma ko bhej do") only that distributor's
 * lines go, and the rest stay on the draft. Refused while what would be sent
 * is empty, has an open question, or has a line with no distributor yet.
 */
export async function sendOrder(
  shopId: string,
  orderId: string,
  onlyDistributorId: string | null = null,
): Promise<SendResult> {
  const context = await loadContext(shopId, orderId);
  if (context.status !== "draft") throw new OrderError("not_draft");
  const ids = distributorIds(context);
  if (onlyDistributorId && !ids.includes(onlyDistributorId)) throw new OrderError("not_allowed");

  const catalogue = await catalogueFor(ids, contextIds(context, context.lines));
  const view = toView(context, context.lines, catalogue);
  const going = onlyDistributorId
    ? view.lines.filter((line) => line.distributor_id === onlyDistributorId)
    : view.lines;
  if (going.length === 0 || going.some((line) => line.clarification || !line.distributor_id)) {
    throw new OrderError("not_ready");
  }
  const staying = onlyDistributorId
    ? view.lines.filter((line) => line.distributor_id !== onlyDistributorId)
    : [];

  const parts = context.distributors
    .map((distributor) => going.filter((line) => line.distributor_id === distributor.id))
    .filter((lines) => lines.length > 0)
    .map((lines) => ({
      distributor_id: lines[0].distributor_id,
      lines: lines.map(lineRow),
      total: estimateTotal(lines, catalogue),
    }));

  const { data, error } = await db().rpc("send_draft", {
    p_order_id: orderId,
    p_parts: parts,
    p_rest_lines: staying.map(lineRow),
    p_rest_total: estimateTotal(staying, catalogue),
  });
  if (error) {
    console.error("orders: send failed", error.code);
    throw new OrderError(error.code === "P0002" ? "not_draft" : "server");
  }
  const sent = await Promise.all((data as string[]).map((id) => getOrder(shopId, id)));
  return { sent, draft: await getOrder(shopId, orderId) };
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

/**
 * Copies a past order's lines into the open draft. They replace that
 * distributor's lines on the draft; other distributors' lines stay.
 */
export async function repeatOrder(shopId: string, orderId: string): Promise<OrderView> {
  const source = await loadContext(shopId, orderId);
  if (source.lines.length === 0 || source.status === "cancelled") throw new OrderError("not_ready");
  const draft = await loadContext(shopId, await ensureDraft(shopId));
  if (draft.id === source.id) return getOrder(shopId, draft.id);
  const from = source.orderDistributorId;
  const kept = from ? draft.lines.filter((line) => line.distributor_id !== from) : [];
  return persist(draft, [
    ...kept,
    ...source.lines.map((line) => ({
      ...line,
      clarification: null,
      resolved_by: "auto",
      distributor_id: from ?? line.distributor_id,
    })),
  ]);
}
