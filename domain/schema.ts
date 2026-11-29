/**
 * Kirana order shapes, from the Build Spec's record_order_lines tool schema.
 * Everything that knows about kiranas lives in domain/, so a different
 * Round 2 brief changes this folder and nothing else.
 */

export const UNITS = [
  "piece",
  "carton",
  "box",
  "dozen",
  "kg",
  "litre",
  "packet",
] as const;

export type Unit = (typeof UNITS)[number];

export type OrderLine = {
  raw_phrase: string;
  brand: string | null;
  item: string;
  variant: string | null;
  pack_size: string | null;
  quantity: number | null;
  unit: Unit;
  needs_quantity: boolean;
  catalogue_item_id: string | null;
  confidence: number;
  replaces_line_index: number | null;
};

/**
 * "distributor": which distributor should get it. "unavailable": no
 * distributor can supply it now, so take it off? Otherwise a question about
 * the product.
 */
export type LineQuestionKind = "distributor" | "unavailable";

export type Clarification = {
  line_index: number;
  question_hi: string;
  options: string[];
  kind?: LineQuestionKind;
};

export type ParsedOrder = {
  lines: OrderLine[];
  clarifications: Clarification[];
  /** Positions (0-based) of lines already on the order that he asked to take off. */
  removes_line_indexes: number[];
};

/** A parsed line after routing: which distributor it goes to; null while that is being asked. */
export type RoutedLine = OrderLine & { distributor_id: string | null };

export type RoutedOrder = Omit<ParsedOrder, "lines"> & {
  lines: RoutedLine[];
  /** Items left off: none of the shop's distributors has them in stock, or no catalogue does. */
  unavailable: string[];
};

/** The open question on a saved line. */
export type LineQuestion = {
  question_hi: string;
  options: string[];
  kind?: LineQuestionKind;
};

export type ResolvedBy = "auto" | "voice" | "tap";
export type Delta = "new" | "same" | "more" | "less";

/** One of the shop's distributors. */
export type Distributor = { id: string; name: string };

/** A line as the phone sends it to be saved. */
export type DraftLine = Omit<OrderLine, "needs_quantity" | "replaces_line_index"> & {
  clarification: LineQuestion | null;
  resolved_by: ResolvedBy | null;
  /** Whose order the line goes on. A matched line always has its catalogue row's distributor. */
  distributor_id: string | null;
};

/** A saved line as the server returns it, with what the screen needs. */
export type SavedLine = DraftLine & {
  delta_vs_last: Delta | null;
  /** Catalogue name, variant and pack; null when the line is unmatched. */
  label: string | null;
  /** Estimated value at MRP; null when unmatched or without a quantity. */
  line_total: number | null;
};

/**
 * draft: still being spoken. sent: placed, in the distributor's inbox.
 * accepted / dispatched / delivered: the distributor's progress.
 * declined: the distributor cannot supply it. cancelled: the shop took it back.
 */
export type OrderStatus =
  | "draft"
  | "sent"
  | "accepted"
  | "dispatched"
  | "delivered"
  | "declined"
  | "cancelled";

export type OrderView = {
  id: string;
  status: OrderStatus;
  created_at: string;
  sent_at: string | null;
  /** When the status last changed. */
  updated_at: string;
  /** What the distributor wrote when accepting or declining. */
  distributor_note: string | null;
  estimated_total: number | null;
  lines: SavedLine[];
  /** Whose inbox a placed order is in; null for the draft, which spans distributors. */
  distributor_id: string | null;
  /** The shop's distributors, in the shop's order, for names and grouping. */
  distributors: Distributor[];
};
