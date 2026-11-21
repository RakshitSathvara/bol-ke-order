import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { SESSION_COOKIE, verifySession, type Role, type Session } from "./session";

/**
 * The session check every route handler makes for itself. The proxy has
 * already turned away requests without a valid cookie; this is the check that
 * counts, and it is where a route learns which shop or distributor is asking.
 */

export type StoreSession = Session & { role: "store"; shopId: string };
export type DistributorSession = Session & { role: "distributor" };

async function currentSession(role: Role): Promise<Session | null> {
  const jar = await cookies();
  return verifySession(jar.get(SESSION_COOKIE[role])?.value, role, env().SESSION_SECRET);
}

export async function storeSession(): Promise<StoreSession | null> {
  return (await currentSession("store")) as StoreSession | null;
}

export async function distributorSession(): Promise<DistributorSession | null> {
  return (await currentSession("distributor")) as DistributorSession | null;
}

export function unauthorized(): NextResponse {
  return NextResponse.json({ error: "unauthorized" }, { status: 401 });
}

/** The signed-in shop, in the shape the store's data layer takes. */
export async function storeScope() {
  const session = await storeSession();
  return session
    ? { shopId: session.shopId, distributorId: session.distributorId, loginId: session.loginId }
    : null;
}

/** The signed-in distributor, in the shape the distributor's data layer takes. */
export async function distributorScope() {
  const session = await distributorSession();
  return session
    ? { distributorId: session.distributorId, loginId: session.loginId, name: session.name }
    : null;
}
