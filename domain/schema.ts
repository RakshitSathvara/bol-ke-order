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
 * "distributor": which distributor should get it. "unavailable": the
 * one it was for is out of it, so another agency, pending orders, or take it
 * off? Otherwise a question about the product.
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
  /** The same items as they go on the shop's pending orders. */
  pending: PendingInput[];
};

/** An item no agency has now, to be kept on the shop's pending orders. */
export type PendingInput = {
  name: string;
  catalogue_item_id: string | null;
  quantity: number;
  unit: Unit;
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

/** One agency's rate for a line's product: what the review screen compares. */
export type AgencyRate = {
  distributor_id: string;
  catalogue_item_id: string;
  /** For one of the line's own unit; null when the agency has not given a rate. */
  rate: number | null;
  in_stock: boolean;
};

/** Why good goods received were fewer than the agency accepted. */
export const DELIVERY_REASONS = ["short", "damaged", "expired", "wrong_item"] as const;
export type DeliveryReason = (typeof DELIVERY_REASONS)[number];

/** What the shop did about goods the agency could not supply. */
export type ShortageAction = "next_order" | "pending" | "ignored";

/** A saved line as the server returns it, with what the screen needs. */
export type SavedLine = DraftLine & {
  delta_vs_last: Delta | null;
  /** Catalogue name, variant and pack; null when the line is unmatched. */
  label: string | null;
  /** The agency's rate for one selling unit: as it was when the order was sent, or today's on a draft. */
  unit_price: number | null;
  /** Selling units in one of the line's own unit; null when the carton or box size is not known. */
  units_per: number | null;
  /** Value at the agency's rate, for the accepted quantity once there is one; null when not known. */
  line_total: number | null;
  /** False on an order sent before prices were saved: its item prices are today's. */
  price_saved: boolean;
  /** What the agency can supply, in the line's own unit; null until it accepts. 0 is "not available". */
  accepted_quantity: number | null;
  /** Good goods the shop received; null until it checked the delivery. */
  received_quantity: number | null;
  received_reason: DeliveryReason | null;
  received_note: string | null;
  shortage_action: ShortageAction | null;
  /** Every agency's rate for this product, on a draft line more than one of them sells. */
  rates?: AgencyRate[];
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
  /** Value of the order: of what the agency accepted, once it has. */
  estimated_total: number | null;
  lines: SavedLine[];
  /** True while an item on it was sent at a price that was not saved. */
  prices_are_todays: boolean;
  /** yyyy-mm-dd, as the agency last gave it, and as it first did. */
  expected_date: string | null;
  first_expected_date: string | null;
  accepted_at: string | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  /** When the shop checked the delivery; the order is complete from then. */
  confirmed_at: string | null;
  /** open: a problem was reported and the agency has not agreed yet. */
  problem_status: "open" | "agreed" | null;
  problem_reply: string | null;
  payable_total: number | null;
  disputed_total: number;
  /** Whose inbox a placed order is in; null for the draft, which spans distributors. */
  distributor_id: string | null;
  /** The shop's distributors, in the shop's order, for names and grouping. */
  distributors: Distributor[];
};
