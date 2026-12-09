import type { DeliveryReason, OrderStatus, Unit } from "@/domain/schema";
import type { OrderSteps } from "@/lib/orders/steps";

/** Shapes the distributor's screens read. Shared by routes and the browser. */

/** The statuses a distributor ever sees: drafts and cancelled orders are the shop's business. */
export type InboxStatus = Exclude<OrderStatus, "draft" | "cancelled">;

export type DistributorProfile = {
  distributor: { id: string; name: string; whatsapp_number: string };
  /** Every distributor, for the site's picker: there is no sign-in to tell them apart. */
  distributors: { id: string; name: string }[];
};

export type InboxOrder = OrderSteps & {
  id: string;
  status: InboxStatus;
  shop_id: string;
  shop_name: string;
  sent_at: string | null;
  updated_at: string;
  /** Value of the order: of what was accepted, once it was. */
  estimated_total: number | null;
  line_count: number;
  /** True when less than what was ordered was accepted. */
  partly: boolean;
};

export type InboxLine = {
  line_index: number;
  catalogue_item_id: string | null;
  /** Marked in stock in the catalogue now. */
  in_stock: boolean;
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
  /** The agency's rate for one selling unit, as it was when the order was sent. */
  unit_price: number | null;
  units_per: number | null;
  /** False on an order sent before prices were saved: the rate is today's. */
  price_saved: boolean;
  accepted_quantity: number | null;
  received_quantity: number | null;
  received_reason: DeliveryReason | null;
  received_note: string | null;
  line_total: number | null;
};

export type InboxOrderDetail = InboxOrder & {
  shop_phone: string | null;
  distributor_note: string | null;
  prices_are_todays: boolean;
  lines: InboxLine[];
};

export type ShopRow = {
  id: string;
  name: string;
  owner_phone: string | null;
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
  /** Accepted or dispatched orders, by delivery day. */
  deliveries: InboxOrder[];
  /** Delivered orders the shop has reported a problem with. */
  problems: InboxOrder[];
  recent: InboxOrder[];
  demand: DemandRow[];
};
