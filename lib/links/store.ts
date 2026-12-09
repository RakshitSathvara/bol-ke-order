import "server-only";
import { forgetShop } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { afterAnswer, afterAsk, type Link, type LinkStatus, type Side } from "./rules";
import type { DistributorRequest, ListedDistributor, StoreLink, StoreLinks } from "./types";

/**
 * Links between shops and distributors, and the people each side names who
 * are not with us yet (Plan 04, steps 5 and 6). Every function takes the side
 * that is asking from the guard; nothing here trusts an id from the browser
 * for whose link it is.
 */

export class LinkError extends Error {
  constructor(
    readonly code:
      | "not_found" // no such distributor, or not one a shop can tick
      | "not_asked" // an answer to a question nobody asked
      | "not_a_shop" // the number is a distributor's
      | "not_a_distributor" // the number is a shop's
      | "server",
  ) {
    super(code);
    this.name = "LinkError";
  }
}

const failed = (label: string, code?: string): never => {
  console.error(`links: ${label} failed`, code ?? "");
  throw new LinkError("server");
};

type LinkRow = {
  shop_id: string;
  distributor_id: string;
  status: LinkStatus;
  requested_by: Side | null;
  created_at: string;
  decided_at: string | null;
};

async function readLink(shopId: string, distributorId: string): Promise<LinkRow | null> {
  const { data, error } = await db()
    .from("shop_distributors")
    .select("shop_id, distributor_id, status, requested_by, created_at, decided_at")
    .eq("shop_id", shopId)
    .eq("distributor_id", distributorId)
    .maybeSingle();
  if (error) failed("link lookup", error.code);
  return (data as LinkRow | null) ?? null;
}

async function writeLink(shopId: string, distributorId: string, current: LinkRow | null, next: Link): Promise<void> {
  const now = new Date().toISOString();
  if (!current) {
    const { error } = await db()
      .from("shop_distributors")
      .insert({ shop_id: shopId, distributor_id: distributorId, status: next.status, requested_by: next.requested_by });
    if (error) failed("link insert", error.code);
  } else {
    const change: Record<string, unknown> = {
      status: next.status,
      requested_by: next.requested_by,
      decided_at: next.status === "pending" ? null : now,
    };
    // Asked again after a no: it joins the end of the shop's list, like a new one.
    if (current.status === "declined") change.created_at = now;
    const { error } = await db()
      .from("shop_distributors")
      .update(change)
      .eq("shop_id", shopId)
      .eq("distributor_id", distributorId);
    if (error) failed("link update", error.code);
  }
  // This server sees the change at once; others within their 30 seconds.
  if (next.status === "active" || current?.status === "active") forgetShop(shopId);
}

async function ask(shopId: string, distributorId: string, asker: Side): Promise<void> {
  const current = await readLink(shopId, distributorId);
  const next = afterAsk(current, asker);
  if (next) await writeLink(shopId, distributorId, current, next);
}

async function answer(shopId: string, distributorId: string, answerer: Side, yes: boolean): Promise<void> {
  const current = await readLink(shopId, distributorId);
  const next = afterAnswer(current, answerer, yes);
  if (next === "not_asked") throw new LinkError("not_asked");
  await writeLink(shopId, distributorId, current, next);
}

// --- What a shop can tick ---------------------------------------------------

/**
 * Every distributor that has finished its own setup and has at least one item
 * in stock, alphabetical. A distributor with nothing to sell is left out:
 * every spoken item would come back "not available". Name and address only:
 * no prices and no phone number before a link is active.
 */
export async function listableDistributors(): Promise<ListedDistributor[]> {
  const { data, error } = await db()
    .from("distributors")
    .select("id, name, address")
    .not("setup_done_at", "is", null)
    .order("name")
    .limit(500);
  if (error) failed("distributor list", error.code);
  const candidates = (data ?? []) as ListedDistributor[];
  // One small count each: there are few distributors, and this stays exact.
  const stocked = await Promise.all(
    candidates.map(async (distributor) => {
      const { count, error: countError } = await db()
        .from("catalogue_items")
        .select("id", { count: "exact", head: true })
        .eq("distributor_id", distributor.id)
        .eq("in_stock", true);
      if (countError) failed("stock count", countError.code);
      return (count ?? 0) > 0;
    }),
  );
  return candidates.filter((_, index) => stocked[index]);
}

// --- The shop's side ----------------------------------------------------------

/** The shop ticks a distributor: a request, or a yes when that distributor asked first. */
export async function shopAsks(shopId: string, distributorId: string): Promise<void> {
  const listed = await listableDistributors();
  const current = await readLink(shopId, distributorId);
  // A distributor that asked the shop can be answered even if it is not in the list yet.
  const askedUs = current?.status === "pending" && current.requested_by === "distributor";
  if (!askedUs && !listed.some((distributor) => distributor.id === distributorId)) throw new LinkError("not_found");
  const next = afterAsk(current, "shop");
  if (next) await writeLink(shopId, distributorId, current, next);
}

/** The shop answers a distributor that asked it. */
export const shopAnswers = (shopId: string, distributorId: string, yes: boolean) =>
  answer(shopId, distributorId, "shop", yes);

type AccountByPhone = { role: "store" | "distributor"; shop_id: string | null; distributor_id: string | null };

async function accountByPhone(phone: string): Promise<AccountByPhone | null> {
  const { data, error } = await db()
    .from("accounts")
    .select("role, shop_id, distributor_id")
    .eq("login_id", phone)
    .maybeSingle();
  if (error) failed("account lookup", error.code);
  return (data as AccountByPhone | null) ?? null;
}

/**
 * "Mera distributor yahan nahin hai": kept for the team and shown only to this
 * shop (decision 8). Nothing is sent to that number. A number that is already
 * a distributor with us becomes a link request at once.
 */
export async function requestDistributor(
  shopId: string,
  request: { name: string; address: string | null; phone: string },
): Promise<{ linked: boolean }> {
  const account = await accountByPhone(request.phone);
  if (account?.role === "store") throw new LinkError("not_a_distributor");
  const linked = Boolean(account?.distributor_id);
  if (linked) await ask(shopId, account!.distributor_id!, "shop");
  const { error } = await db()
    .from("distributor_requests")
    .upsert(
      {
        shop_id: shopId,
        name: request.name,
        address: request.address,
        phone: request.phone,
        status: linked ? "joined" : "waiting",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "shop_id,phone" },
    );
  if (error) failed("distributor request", error.code);
  return { linked };
}

const ORDER: Record<string, number> = { "pending:distributor": 0, active: 1, "pending:shop": 2, declined: 3 };
const rank = (link: StoreLink) =>
  ORDER[link.status === "pending" ? `pending:${link.requested_by}` : link.status] ?? 4;

/** Everything the shop's link screens show. */
export async function shopLinks(shopId: string): Promise<StoreLinks> {
  const [links, listed, requests] = await Promise.all([
    db()
      .from("shop_distributors")
      .select("status, requested_by, created_at, decided_at, distributors!inner(id, name, address, whatsapp_number)")
      .eq("shop_id", shopId)
      .order("created_at"),
    listableDistributors(),
    db()
      .from("distributor_requests")
      .select("id, name, address, phone, status, created_at")
      .eq("shop_id", shopId)
      .neq("status", "dropped")
      .order("created_at", { ascending: false }),
  ]);
  if (links.error) failed("link list", links.error.code);
  if (requests.error) failed("request list", requests.error.code);

  type Row = Omit<LinkRow, "shop_id" | "distributor_id"> & {
    distributors: { id: string; name: string; address: string | null; whatsapp_number: string };
  };
  const mine: StoreLink[] = (links.data as unknown as Row[])
    .map((row) => ({
      distributor_id: row.distributors.id,
      name: row.distributors.name,
      address: row.distributors.address,
      whatsapp_number: row.status === "active" ? row.distributors.whatsapp_number : null,
      status: row.status,
      requested_by: row.requested_by,
      decided_at: row.decided_at,
    }))
    .sort((a, b) => rank(a) - rank(b));
  // A declined one stays in `links`, where the shop can ask again.
  const linked = new Set(mine.map((link) => link.distributor_id));
  return {
    links: mine,
    available: listed.filter((distributor) => !linked.has(distributor.id)),
    requests: (requests.data ?? []) as DistributorRequest[],
  };
}

/**
 * A new shop's number may have been named by distributors already: each
 * invitation becomes a request for the shop to answer, the first thing on its
 * second setup screen.
 */
export async function claimInvites(shopId: string, phone: string): Promise<void> {
  const { data, error } = await db()
    .from("shop_invites")
    .select("id, distributor_id")
    .eq("phone", phone)
    .eq("status", "waiting");
  if (error) failed("invite lookup", error.code);
  for (const invite of (data ?? []) as { id: string; distributor_id: string }[]) {
    await ask(shopId, invite.distributor_id, "distributor");
    const marked = await db()
      .from("shop_invites")
      .update({ status: "joined", updated_at: new Date().toISOString() })
      .eq("id", invite.id);
    if (marked.error) failed("invite update", marked.error.code);
  }
}

// --- The distributor's side -------------------------------------------------

/** The distributor answers a shop that asked it (decision 5: the demo's distributors may too). */
export const distributorAnswers = (distributorId: string, shopId: string, yes: boolean) =>
  answer(shopId, distributorId, "distributor", yes);

/**
 * "Add a shop" by name and phone. A number that is a shop with us gets a
 * request to accept; any other is kept as an invitation, shown only to this
 * distributor, that becomes a request when the number signs up. Nothing is
 * sent to that number.
 */
export async function distributorAdds(
  distributorId: string,
  shop: { name: string; phone: string },
): Promise<{ linked: boolean }> {
  const account = await accountByPhone(shop.phone);
  if (account?.role === "distributor") throw new LinkError("not_a_shop");
  if (account?.shop_id) {
    await ask(account.shop_id, distributorId, "distributor");
    return { linked: true };
  }
  const { error } = await db()
    .from("shop_invites")
    .upsert(
      {
        distributor_id: distributorId,
        shop_name: shop.name,
        phone: shop.phone,
        status: "waiting",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "distributor_id,phone" },
    );
  if (error) failed("invite insert", error.code);
  return { linked: false };
}

/**
 * When a number signs up as a distributor: every shop that named it becomes
 * a pending link asked by that shop, and the request is marked joined.
 */
export async function claimRequests(distributorId: string, phone: string): Promise<void> {
  const { data, error } = await db()
    .from("distributor_requests")
    .select("id, shop_id")
    .eq("phone", phone)
    .eq("status", "waiting");
  if (error) failed("request lookup", error.code);
  for (const request of (data ?? []) as { id: string; shop_id: string }[]) {
    await ask(request.shop_id, distributorId, "shop");
    const marked = await db()
      .from("distributor_requests")
      .update({ status: "joined", updated_at: new Date().toISOString() })
      .eq("id", request.id);
    if (marked.error) failed("request update", marked.error.code);
  }
}
