import { NextResponse } from "next/server";
import { endSession } from "@/lib/auth/accounts";
import { isSite, secureRequest } from "@/lib/auth/http";
import { readJson } from "@/lib/shop/http";

/**
 * POST /api/auth/signout { site } -> { next }: signs this browser out of one
 * site. The device still counts as having signed in, so that site's pages
 * open the sign-in page next time, with a link to the demo.
 */
export async function POST(request: Request) {
  const body = (await readJson(request)) as { site?: unknown } | null;
  if (!isSite(body?.site)) return NextResponse.json({ error: "invalid_site" }, { status: 400 });
  await endSession(body.site, secureRequest(request));
  return NextResponse.json({ next: `/${body.site}/login` });
}
