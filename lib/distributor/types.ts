import type { OrderStatus, Unit } from "@/domain/schema";

/** Shapes the distributor's screens read. Shared by routes and the browser. */

/** The statuses a distributor ever sees: drafts and cancelled orders are the shop's business. */
export type InboxStatus = Exclude<OrderStatus, "draft" | "cancelled">;

export type DistributorProfile = {
  distributor: { id: string; name: string; whatsapp_number: string };
  account: { login_id: string; name: string };
};

export type InboxOrder = {
  id: string;
  status: InboxStatus;
  shop_id: string;
  shop_name: string;
  sent_at: string | null;
  updated_at: string;
  estimated_total: number | null;
  line_count: number;
};

export type InboxLine = {
  /** Catalogue name, or what the shop said when it matched nothing. */
  label: string;
  code: string | null;
  matched: boolean;
  quantity: number | null;
  unit: Unit;
  /** Selling units: cartons and dozens multiplied out. Null when unmatched. */
  units: number | null;
  /** What one selling unit is called: piece, packet, kg. */
  sold_as: Unit | null;
  mrp: number | null;
  line_total: number | null;
};

export type InboxOrderDetail = InboxOrder & {
  shop_phone: string | null;
  distributor_note: string | null;
  lines: InboxLine[];
};

export type ShopRow = {
  id: string;
  name: string;
  owner_phone: string | null;
  /** The shop's login id; null if it has no login yet. */
  login_id: string | null;
  last_login_at: string | null;
  orders: number;
  value: number;
  last_order_at: string | null;
};

export type DemandRow = {
  catalogue_item_id: string;
  label: string;
  code: string | null;
  /** Selling units ordered in the last 30 days. */
  units: number;
  sold_as: Unit;
  orders: number;
};

export type DistributorOverview = {
  name: string;
  counts: { new: number; in_progress: number; shops: number; catalogue_items: number };
  month: { orders: number; value: number };
  today: { orders: number; value: number };
  waiting: InboxOrder[];
  recent: InboxOrder[];
  demand: DemandRow[];
};
