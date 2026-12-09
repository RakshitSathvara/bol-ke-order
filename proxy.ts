import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { originAllowed, pageRedirect, siteOf, whoIsAsking } from "@/lib/auth/access";
import { signInSettings } from "@/lib/auth/passcode";
import { SEEN_COOKIE, SESSION_COOKIE } from "@/lib/auth/session";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Two checks before a request reaches the app:
 *
 * - A state-changing API call sent from another site is turned away.
 * - A page of either site is sent to sign-in or to its setup when the cookie
 *   says so (lib/auth/access.ts). This reads the signed cookie only, with no
 *   database call; every route still asks the guard (lib/auth/guard.ts).
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/api/")) {
    if (
      !SAFE_METHODS.has(request.method) &&
      !originAllowed(request.headers.get("origin"), request.headers.get("host"))
    ) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
    return NextResponse.next();
  }

  const site = siteOf(pathname);
  if (!site) return NextResponse.next();
  const asking = whoIsAsking(
    site,
    {
      session: request.cookies.get(SESSION_COOKIE[site])?.value,
      seen: request.cookies.get(SEEN_COOKIE[site])?.value,
    },
    signInSettings({ SESSION_SECRET: process.env.SESSION_SECRET, DEMO_PASSCODE: process.env.DEMO_PASSCODE }),
  );
  const to = pageRedirect(pathname, asking);
  return to ? NextResponse.redirect(new URL(to, request.url)) : NextResponse.next();
}

export const config = {
  // The API takes the writes; the two sites' pages take the sign-in redirects.
  matcher: ["/api/:path*", "/store/:path*", "/distributor/:path*"],
};
