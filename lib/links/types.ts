import type { LinkStatus, Side } from "./rules";

/** Shapes the link screens read (Plan 04, steps 5 and 6). Shared by routes and the browser. */

export type { LinkStatus, Side };

/** One of the shop's links, as the shop sees it. */
export type StoreLink = {
  distributor_id: string;
  name: string;
  address: string | null;
  /** Only once the link is active: no phone number before both have said yes. */
  whatsapp_number: string | null;
  status: LinkStatus;
  /** Who asked: null on the links made before anyone had to. */
  requested_by: Side | null;
  decided_at: string | null;
};

/** A distributor a shop can tick: it has finished its setup and has something in stock. */
export type ListedDistributor = { id: string; name: string; address: string | null };

/** A distributor the shop named that is not with us yet (decision 8). */
export type DistributorRequest = {
  id: string;
  name: string;
  address: string | null;
  phone: string;
  /** waiting: not signed up yet; joined: it did, and the request became a link. */
  status: "waiting" | "joined" | "dropped";
  created_at: string;
};

export type StoreLinks = {
  /** Every link the shop has: the ones to answer first, then active, waiting and declined. */
  links: StoreLink[];
  /** Distributors to tick, alphabetical, without the ones already linked or asked. */
  available: ListedDistributor[];
  requests: DistributorRequest[];
};

/** A shop the distributor named that has not signed up yet. */
export type ShopInvite = {
  id: string;
  shop_name: string;
  phone: string;
  status: "waiting" | "joined" | "dropped";
  created_at: string;
};
