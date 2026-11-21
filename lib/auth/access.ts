import type { Role } from "./session";

/** Which requests need which login. Pure, so the rules are unit-tested. */

export type Access =
  | { kind: "public" }
  | { kind: "login"; role: Role } // a sign-in page: public, but skipped when already signed in
  | { kind: "portal"; role: Role; api: boolean };

const under = (pathname: string, base: string) =>
  pathname === base || pathname.startsWith(`${base}/`);

export function accessFor(pathname: string): Access {
  if (pathname === "/store/login") return { kind: "login", role: "store" };
  if (pathname === "/distributor/login") return { kind: "login", role: "distributor" };

  if (under(pathname, "/api/store")) return { kind: "portal", role: "store", api: true };
  if (under(pathname, "/api/distributor")) return { kind: "portal", role: "distributor", api: true };
  if (under(pathname, "/store")) return { kind: "portal", role: "store", api: false };
  if (under(pathname, "/distributor")) return { kind: "portal", role: "distributor", api: false };

  // The landing page, sign-in and sign-out, the health check, and anything
  // that does not exist (which simply 404s).
  return { kind: "public" };
}

/**
 * Same-origin check for state-changing requests. A browser always sends Origin
 * on a cross-site POST; a request with no Origin is not a browser form attack.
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
