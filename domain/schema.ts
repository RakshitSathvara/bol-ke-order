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

export type Clarification = {
  line_index: number;
  question_hi: string;
  options: string[];
};

export type ParsedOrder = {
  lines: OrderLine[];
  clarifications: Clarification[];
  /** Positions (0-based) of lines already on the order that he asked to take off. */
  removes_line_indexes: number[];
};

/** The open question on a saved line. */
export type LineQuestion = {
  question_hi: string;
  options: string[];
};

export type ResolvedBy = "auto" | "voice" | "tap";
export type Delta = "new" | "same" | "more" | "less";

/** A line as the phone sends it to be saved. */
export type DraftLine = Omit<OrderLine, "needs_quantity" | "replaces_line_index"> & {
  clarification: LineQuestion | null;
  resolved_by: ResolvedBy | null;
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
};
