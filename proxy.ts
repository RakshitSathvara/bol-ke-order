import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { accessFor, originAllowed } from "@/lib/auth/access";
import { SESSION_COOKIE, verifySession } from "@/lib/auth/session";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * The gate in front of both sites. /store needs a store login and
 * /distributor a distributor login; each has its own cookie, so the two never
 * unlock each other. Route handlers check the session again for themselves.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    !SAFE_METHODS.has(request.method) &&
    !originAllowed(request.headers.get("origin"), request.headers.get("host"))
  ) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const access = accessFor(pathname);
  if (access.kind === "public") return NextResponse.next();

  const secret = process.env.SESSION_SECRET;
  const session = secret
    ? await verifySession(request.cookies.get(SESSION_COOKIE[access.role])?.value, access.role, secret)
    : null;

  if (access.kind === "login") {
    // Already signed in: go straight to the site.
    return session
      ? NextResponse.redirect(new URL(`/${access.role}`, request.url))
      : NextResponse.next();
  }

  if (session) return NextResponse.next();
  if (access.api) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.redirect(new URL(`/${access.role}/login`, request.url));
}

export const config = {
  // Everything except Next's own static assets and the app icon / manifest.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest).*)",
  ],
};
