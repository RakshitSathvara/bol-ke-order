/**
 * The sign-in cookies' names, apart from lib/auth/session.ts so that pages can
 * use them without Node's crypto.
 */

export type Site = "store" | "distributor";

export const SITES: readonly Site[] = ["store", "distributor"];

/** Each site has its own session, so one browser can be signed in to both. */
export const SESSION_COOKIE: Record<Site, string> = {
  store: "bko_session_store",
  distributor: "bko_session_distributor",
};

/**
 * "This device has signed in to this site before." Plain and readable by the
 * page: it proves nothing and unlocks nothing. With it and no session, the
 * site's pages open the sign-in page rather than the demo (Plan 04, decision
 * 3), so a shopkeeper whose session ran out does not speak an order into the
 * demo. The sign-in page's demo link clears it.
 */
export const SEEN_COOKIE: Record<Site, string> = {
  store: "bko_seen_store",
  distributor: "bko_seen_distributor",
};
