import type { OrderStatus, Unit } from "@/domain/schema";
import type { SpokenLanguage } from "@/lib/stt/language";

/** Shapes the store's screens read. Shared by routes and the browser. */

export type ShopInfo = {
  shop: {
    id: string;
    name: string;
    owner_phone: string | null;
    /** Free text, shown to a distributor once their link is active. */
    address: string | null;
    /** The starting language: a doubtful clip is heard in it before any has passed. */
    language_code: SpokenLanguage;
    /** The languages its clips may be heard in. */
    languages: SpokenLanguage[];
  };
  /**
   * The distributors this shop buys from: active links only, in the shop's
   * order. Only each distributor can change its own details.
   */
  distributors: { id: string; name: string; whatsapp_number: string; address: string | null }[];
  /** Distributors this shop asked that have not answered yet. */
  waiting: { id: string; name: string }[];
  /** Distributors that asked this shop, for it to answer on the Shop screen. */
  invited: { id: string; name: string }[];
  /**
   * Distributors that said yes in the last 30 seconds, whose items this
   * server does not show yet (lib/auth/guard.ts): "abhi aa raha hai".
   */
  arriving: { id: string; name: string }[];
  services: {
    /** Speech in and out (Sarvam). Off when the server has no speech key. */
    speech: boolean;
    /** Order understanding (Claude). */
    parsing: boolean;
  };
  /** The shared demo shop: anyone with no session sees and changes it. */
  demo: boolean;
  /** Sign-in is on on this server, so the demo bar offers it. */
  sign_in: boolean;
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
  /** False while the distributor has it marked out of stock. */
  in_stock: boolean;
  /** The picker's shelf (domain/categories.ts); null on a row typed without one. */
  category: string | null;
  /** The shared list's product this row stocks; null on a row typed by hand. */
  product_key: string | null;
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
