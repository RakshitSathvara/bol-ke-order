/**
 * A link between a shop and a distributor needs the other side's yes
 * (Plan 04, decision 1). Pure, so every case is unit-tested; lib/links/store.ts
 * reads and writes the rows.
 *
 *   pending   one side asked; requested_by says which
 *   active    both agreed
 *   declined  the side that was asked said no; the asker can ask again
 */

export type LinkStatus = "pending" | "active" | "declined";
export type Side = "shop" | "distributor";
export type Link = { status: LinkStatus; requested_by: Side | null };

const other = (side: Side): Side => (side === "shop" ? "distributor" : "shop");

/**
 * What asking does to the link as it stands (null when there is none), or
 * null when it changes nothing. Asking a side that already asked you is a yes.
 */
export function afterAsk(current: Link | null, asker: Side): Link | null {
  if (!current || current.status === "declined") return { status: "pending", requested_by: asker };
  if (current.status === "active") return null;
  if (current.requested_by === asker) return null;
  // The other side asked first: both have now said yes.
  return { status: "active", requested_by: current.requested_by ?? other(asker) };
}

/** What an answer does. Only the side that was asked can answer, and only once. */
export function afterAnswer(current: Link | null, answerer: Side, yes: boolean): Link | "not_asked" {
  if (!current || current.status !== "pending" || current.requested_by !== other(answerer)) return "not_asked";
  return { status: yes ? "active" : "declined", requested_by: current.requested_by };
}
