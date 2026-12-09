import type { OrderStatus, Unit } from "@/domain/schema";
import type { OrderSteps } from "@/lib/orders/steps";
import type { SpokenLanguage } from "@/lib/stt/language";

/** Shapes the store's screens read. Shared by routes and the browser. */

export type ShopInfo = {
  shop: {
    id: string;
    name: string;
    owner_phone: string | null;
    /** The starting language: a doubtful clip is heard in it before any has passed. */
    language_code: SpokenLanguage;
    /** The languages its clips may be heard in. */
    languages: SpokenLanguage[];
  };
  /** The distributors this shop buys from, in the shop's order. Only each distributor can change its own. */
  distributors: { id: string; name: string; whatsapp_number: string }[];
  services: {
    /** Speech in and out (Sarvam). Off when the server has no speech key. */
    speech: boolean;
    /** Order understanding (Claude). */
    parsing: boolean;
  };
};

export type OrderSummary = OrderSteps & {
  id: string;
  status: OrderStatus;
  created_at: string;
  sent_at: string | null;
  updated_at: string;
  estimated_total: number | null;
  /** True when the agency accepted less than was ordered. */
  partly: boolean;
  line_count: number;
  open_questions: number;
  /** Whose inbox a placed order is in; null for the draft. */
  distributor_name: string | null;
  /** Lines per distributor id: on the draft, what repeating that distributor's order replaces. */
  lines_per_distributor: Record<string, number>;
  /** What the distributor wrote when accepting or declining. */
  distributor_note: string | null;
};

/** `own`: a word this shop added or taught; otherwise it came with the catalogue. */
export type CatalogueAlias = { id: string; alias: string; own: boolean };

export type CatalogueRow = {
  id: string;
  /** Whose catalogue row this is. */
  distributor_id: string;
  /** The distributor's item code, when it has one. */
  code: string | null;
  brand: string | null;
  name: string;
  variant: string | null;
  pack_size: string | null;
  unit: Unit;
  mrp: number | null;
  case_size: number | null;
  /** Selling units in a box, when the distributor has given it. */
  box_size: number | null;
  /** False while the distributor has it marked out of stock. */
  in_stock: boolean;
  aliases: CatalogueAlias[];
};

export type ActivityRow = {
  id: string;
  created_at: string;
  transcript: string | null;
  /** The language the transcript is in. */
  language_code: string | null;
  /** Speech-to-text's first guess, and how sure it was. Null on clips from before 30 Nov. */
  heard_as: string | null;
  language_probability: number | null;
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
