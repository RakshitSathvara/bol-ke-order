import type { SignInSettings } from "./passcode";
import { readSession, type Session, type Site } from "./session";

/**
 * Who is asking, and where a page sends them (Plan 04, steps 3 and 4). Pure,
 * so every case is unit-tested. lib/auth/guard.ts and proxy.ts both decide
 * from here.
 */

export type Asking =
  /** A valid session: this account's own shop or business. */
  | { kind: "account"; session: Session }
  /**
   * No valid session on a device that has signed in to this site before, or a
   * session that ran out: the sign-in page, never the demo (decision 3).
   */
  | { kind: "signed_out" }
  /** No session and never signed in here, or sign-in is off: the demo, as before. */
  | { kind: "demo" };

export function whoIsAsking(
  site: Site,
  cookies: { session?: string; seen?: string },
  settings: SignInSettings | null,
  now = Date.now(),
): Asking {
  // With sign-in off, every visitor is in the demo, whatever cookies are left.
  if (!settings) return { kind: "demo" };
  const session = readSession(cookies.session, site, settings.secret, now);
  if (session) return { kind: "account", session };
  if (cookies.session || cookies.seen) return { kind: "signed_out" };
  return { kind: "demo" };
}

/** The site a page belongs to, from its address. */
export function siteOf(pathname: string): Site | null {
  for (const site of ["store", "distributor"] as const) {
    if (pathname === `/${site}` || pathname.startsWith(`/${site}/`)) return site;
  }
  return null;
}

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/**
 * Where a page request goes instead, or null to let it through. Only an
 * optimistic check from the cookie: every route still asks the guard.
 *
 * - The sign-in page: someone signed in goes on to the site, or its setup.
 * - The setup: only someone signed in.
 * - Any other page: a signed-in account whose setup is not done goes to it;
 *   a device that signed in before, without a session, goes to sign in.
 */
export function pageRedirect(pathname: string, asking: Asking): string | null {
  const site = siteOf(pathname);
  if (!site) return null;
  const home = `/${site}`;
  const setup = `${home}/setup`;
  const login = `${home}/login`;

  if (under(pathname, login)) {
    if (asking.kind !== "account") return null;
    return asking.session.ready ? home : setup;
  }
  if (under(pathname, setup)) return asking.kind === "account" ? null : login;
  if (asking.kind === "account") return asking.session.ready ? null : setup;
  if (asking.kind === "signed_out") return login;
  return null;
}

/**
 * Same-origin check for state-changing requests, used by proxy.ts. A browser
 * always sends Origin on a cross-site POST; a request with no Origin is not a
 * browser form attack.
 */
export function originAllowed(origin: string | null, host: string | null): boolean {
  if (!origin) return true;
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
