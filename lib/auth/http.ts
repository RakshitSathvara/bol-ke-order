import { NextResponse } from "next/server";
import type { SignInRefusal } from "./accounts";
import { SITES, isHttps, type Site } from "./session";

/** Shared by the sign-in routes. */

export const isSite = (value: unknown): value is Site => SITES.includes(value as Site);

/** Whether the browser reached us over HTTPS, so cookies can be Secure (plain http in Docker). */
export function secureRequest(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  return forwarded === "https" || isHttps(request.url);
}

export function signInOff(): NextResponse {
  return NextResponse.json({ error: "sign_in_off" }, { status: 503 });
}

export function refusalResponse(refusal: SignInRefusal): NextResponse {
  switch (refusal.error) {
    case "other_site":
      return NextResponse.json(refusal, { status: 409 });
    case "wrong_code":
      return NextResponse.json(refusal, { status: 401 });
    case "locked":
    case "busy":
      return NextResponse.json(refusal, { status: 429 });
    default:
      return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
