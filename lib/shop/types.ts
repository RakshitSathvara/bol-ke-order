import type { OrderStatus, Unit } from "@/domain/schema";

/** Shapes the store's screens read. Shared by routes and the browser. */

export type ShopInfo = {
  shop: { id: string; name: string; owner_phone: string | null; language_code: string };
  /** The distributor this shop buys from. Only the distributor can change it. */
  distributor: { name: string; whatsapp_number: string };
  account: { login_id: string };
  services: {
    /** Speech in and out (Sarvam). Always configured, or the app would not build. */
    speech: boolean;
    /** Order understanding (Claude). */
    parsing: boolean;
  };
};

export type OrderSummary = {
  id: string;
  status: OrderStatus;
  created_at: string;
  sent_at: string | null;
  updated_at: string;
  estimated_total: number | null;
  line_count: number;
  open_questions: number;
};

/** `own`: a word this shop added or taught; otherwise it came with the catalogue. */
export type CatalogueAlias = { id: string; alias: string; own: boolean };

export type CatalogueRow = {
  id: string;
  /** The distributor's item code, when it has one. */
  code: string | null;
  brand: string | null;
  name: string;
  variant: string | null;
  pack_size: string | null;
  unit: Unit;
  mrp: number | null;
  case_size: number | null;
  aliases: CatalogueAlias[];
};

export type ActivityRow = {
  id: string;
  created_at: string;
  transcript: string | null;
  duration_ms: number | null;
  stt_ms: number | null;
  parse_ms: number | null;
};

export type SpeedStats = {
  samples: number;
  median_stt_ms: number | null;
  median_parse_ms: number | null;
  /** Hearing plus understanding, for utterances that were parsed. */
  median_total_ms: number | null;
  p95_total_ms: number | null;
  /** Utterances slower than the 3-second target. */
  slow: number;
};

export type TopItem = {
  catalogue_item_id: string;
  label: string;
  /** Past orders it appeared on. */
  times: number;
  last_quantity: number | null;
  last_unit: Unit;
};

export type Overview = {
  shop_name: string;
  distributor_name: string;
  draft: {
    id: string;
    line_count: number;
    open_questions: number;
    estimated_total: number;
    preview: { label: string; quantity: number | null; unit: Unit }[];
  };
  recent_orders: OrderSummary[];
  /** Orders the distributor is still working on. */
  in_progress: number;
  month: { orders: number; value: number };
  counts: { catalogue_items: number; own_words: number };
  speed: SpeedStats;
  top_items: TopItem[];
};
