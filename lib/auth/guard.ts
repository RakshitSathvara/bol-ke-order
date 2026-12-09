import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { DEMO_DISTRIBUTOR_ID, DEMO_DISTRIBUTOR_IDS, DEMO_SHOP_ID, DISTRIBUTOR_COOKIE } from "@/domain/demo";
import type { Distributor } from "@/domain/schema";
import { db } from "@/lib/db";
import type { DistributorScope } from "@/lib/distributor/store";
import { env } from "@/lib/env";
import { listShopDistributors } from "@/lib/shop/distributors";
import type { StoreScope } from "@/lib/shop/store";
import { whoIsAsking, type Asking } from "./access";
import { signInSettings, type SignInSettings } from "./passcode";
import { SEEN_COOKIE, SESSION_COOKIE, type Session, type Site } from "./session";

/**
 * Whose data a request may read (Plan 04, step 3). Every route asks for its
 * scope and answers 401 without one. A database error is thrown, not turned
 * into "no scope": the page reads a 401 as "sign in again", and a slow
 * database is no reason to.
 *
 * - A valid session: that account's own shop or business.
 * - No session on a device that has never signed in here, or sign-in off:
 *   the demo, as before. The store site works for the demo shop; the
 *   distributor site for Sharma Traders or Gupta Agency, as its picker chose.
 * - A session that ran out, or none on a device that signed in before:
 *   nothing, so the page asks to sign in again (lib/auth/access.ts).
 */

const CACHE_MS = 30_000;
const CACHE_LIMIT = 1000;

type Kept<T> = { at: number; value: T };

/** A small time-limited memory, kept per key so one shop never gets another's answer. */
function keep<T>(cache: Map<string, Kept<T>>, key: string, value: T): T {
  cache.delete(key);
  cache.set(key, { at: Date.now(), value });
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
  return value;
}

function kept<T>(cache: Map<string, Kept<T>>, key: string): T | undefined {
  const entry = cache.get(key);
  return entry && Date.now() - entry.at < CACHE_MS ? entry.value : undefined;
}

/** Each shop's active distributors, kept 30 seconds. */
const shopDistributors = new Map<string, Kept<Distributor[]>>();

/** Each account, once it has its shop or business: that never changes. */
const accounts = new Map<string, Kept<Account>>();

export type Account = {
  id: string;
  site: Site;
  /** The number signed in with, +91 and ten digits. */
  phone: string;
  /** Null until the store setup's first screen is saved. */
  shopId: string | null;
  /** Null until the distributor setup's first screen is saved. */
  distributorId: string | null;
};

/** Sign-in is on only when both settings are given (lib/env.schema.ts). */
export function signIn(): SignInSettings | null {
  return signInSettings(env());
}

async function asking(site: Site): Promise<Asking> {
  const jar = await cookies();
  return whoIsAsking(
    site,
    { session: jar.get(SESSION_COOKIE[site])?.value, seen: jar.get(SEEN_COOKIE[site])?.value },
    signIn(),
  );
}

async function accountFor(session: Session): Promise<Account | null> {
  const known = kept(accounts, session.accountId);
  if (known) return known;
  const { data, error } = await db()
    .from("accounts")
    .select("id, role, login_id, shop_id, distributor_id")
    .eq("id", session.accountId)
    .maybeSingle();
  if (error) {
    console.error("guard: account lookup failed", error.code);
    throw new Error("guard: account lookup failed");
  }
  // Gone, or for the other site: the session no longer stands for anything.
  if (!data || data.role !== session.site) return null;
  const account: Account = {
    id: data.id,
    site: data.role,
    phone: data.login_id,
    shopId: data.shop_id,
    distributorId: data.distributor_id,
  };
  // An account without its shop yet is read again next time: setup is about to give it one.
  return account.shopId || account.distributorId ? keep(accounts, account.id, account) : account;
}

/** A shop's active distributors, kept 30 seconds per shop. Throws when they could not be read. */
async function activeDistributors(shopId: string): Promise<Distributor[]> {
  const known = kept(shopDistributors, shopId);
  if (known) return known;
  try {
    return keep(shopDistributors, shopId, await listShopDistributors(shopId));
  } catch (error) {
    console.error("guard: the shop's distributors could not be read");
    throw error;
  }
}

/**
 * Forget what is kept for a shop, after this server changed its links. Other
 * servers still answer from their own memory for up to 30 seconds.
 */
export function forgetShop(shopId: string): void {
  shopDistributors.delete(shopId);
}

/**
 * The shop the store site works for, with its active distributors, in the
 * shape the store's data layer takes. A signed-in shop with no active
 * distributor yet still gets a scope, with an empty list.
 */
export async function storeScope(): Promise<StoreScope | null> {
  const who = await asking("store");
  if (who.kind === "signed_out") return null;
  let shopId = DEMO_SHOP_ID;
  if (who.kind === "account") {
    const account = await accountFor(who.session);
    // No shop yet: only the setup routes serve it (signedInAccount).
    if (!account?.shopId) return null;
    shopId = account.shopId;
  }
  return { shopId, distributors: await activeDistributors(shopId), demo: who.kind === "demo" };
}

/**
 * The distributor the distributor site works for. In the demo the picker's
 * cookie chooses, and only between the two demo distributors: setting it to a
 * signed-up distributor's id changes nothing.
 */
export async function distributorScope(): Promise<DistributorScope | null> {
  const who = await asking("distributor");
  if (who.kind === "signed_out") return null;
  if (who.kind === "account") {
    const account = await accountFor(who.session);
    return account?.distributorId ? { distributorId: account.distributorId, demo: false } : null;
  }
  const chosen = (await cookies()).get(DISTRIBUTOR_COOKIE)?.value;
  return {
    distributorId: chosen && DEMO_DISTRIBUTOR_IDS.includes(chosen) ? chosen : DEMO_DISTRIBUTOR_ID,
    demo: true,
  };
}

/**
 * The signed-in account, for the setup routes: it has a session but perhaps
 * no shop or business yet. Null in the demo and when signed out.
 */
export async function signedInAccount(site: Site): Promise<Account | null> {
  const who = await asking(site);
  return who.kind === "account" ? accountFor(who.session) : null;
}

export function unauthorized(): NextResponse {
  return NextResponse.json({ error: "unauthorized" }, { status: 401 });
}

/** Refused because the demo is shared: whatever it is given, everyone sees. */
export function notInDemo(): NextResponse {
  return NextResponse.json({ error: "demo" }, { status: 403 });
}
