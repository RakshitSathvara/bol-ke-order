import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { originAllowed } from "@/lib/auth/access";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Turns away a state-changing API call sent from another site. There is no
 * sign-in (lib/auth/guard.ts), so this is the one check in front of the routes.
 */
export function proxy(request: NextRequest) {
  if (
    !SAFE_METHODS.has(request.method) &&
    !originAllowed(request.headers.get("origin"), request.headers.get("host"))
  ) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  return NextResponse.next();
}

export const config = {
  // Only the API takes writes; every page is a plain GET.
  matcher: ["/api/:path*"],
};
