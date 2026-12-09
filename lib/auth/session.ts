import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed session cookies (Plan 04, step 2). Pure, so it is unit-tested, and
 * free of "server-only" so that proxy.ts can read a cookie without a database
 * call.
 *
 * A token is `<payload>.<signature>`, both base64url: the payload is JSON with
 * the account, its site, whether its first-time setup is done and an expiry;
 * the signature is HMAC-SHA256 over the payload with SESSION_SECRET. Node's
 * crypto, no package.
 *
 * Each site has its own cookie, so one browser can be signed in as a shop on
 * /store and as a distributor on /distributor, which is how one person shows
 * the whole path.
 */

import type { Site } from "./cookieNames";

export { SEEN_COOKIE, SESSION_COOKIE, SITES, type Site } from "./cookieNames";

export type Session = {
  accountId: string;
  site: Site;
  /** The first-time setup is done. Pages before that open the setup (proxy.ts). */
  ready: boolean;
  /** Expiry, in seconds since the epoch. */
  exp: number;
};

export const SESSION_SECONDS = 90 * 24 * 60 * 60;
const SEEN_SECONDS = 365 * 24 * 60 * 60;

const toBase64Url = (data: Buffer | string) => Buffer.from(data).toString("base64url");

function sign(payload: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(payload).digest();
}

export function signSession(session: Omit<Session, "exp">, secret: string, now = Date.now()): string {
  const payload = toBase64Url(
    JSON.stringify({
      a: session.accountId,
      s: session.site,
      r: session.ready ? 1 : 0,
      e: Math.floor(now / 1000) + SESSION_SECONDS,
    }),
  );
  return `${payload}.${toBase64Url(sign(payload, secret))}`;
}

/**
 * The session if the token is genuine, unexpired and for this site. Anything
 * else, including a token for the other site, gives null.
 */
export function readSession(
  token: string | undefined,
  site: Site,
  secret: string,
  now = Date.now(),
): Session | null {
  if (!token || !secret) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const expected = sign(payload, secret);
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Record<string, unknown>;
    if (typeof data.a !== "string" || data.a === "" || data.s !== site) return null;
    if (typeof data.e !== "number" || data.e * 1000 <= now) return null;
    return { accountId: data.a, site, ready: data.r === 1, exp: data.e };
  } catch {
    return null;
  }
}

type CookieOptions = {
  httpOnly: boolean;
  secure: boolean;
  sameSite: "lax";
  path: string;
  maxAge: number;
};

/** HttpOnly, SameSite=Lax, Secure on HTTPS (plain http in Docker), for 90 days. */
export function sessionCookieOptions(secure: boolean): CookieOptions {
  return { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: SESSION_SECONDS };
}

export function seenCookieOptions(secure: boolean): CookieOptions {
  return { httpOnly: false, secure, sameSite: "lax", path: "/", maxAge: SEEN_SECONDS };
}

/** Whether a request came over HTTPS, so its cookies can be Secure. */
export function isHttps(url: string): boolean {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}
