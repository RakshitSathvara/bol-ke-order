import { NextResponse } from "next/server";
import { signIn } from "@/lib/auth/accounts";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  signSession,
  type Role,
} from "@/lib/auth/session";
import { checkLoginId } from "@/lib/auth/validate";
import { env } from "@/lib/env";

export const maxDuration = 10;

/**
 * POST /api/auth/login { role, login_id, password } -> { ok, name }
 * Sets that site's session cookie. A wrong id and a wrong password are
 * answered the same way; too many failures answer 429 "locked".
 */
export async function POST(request: Request) {
  let body: { role?: unknown; login_id?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const role: Role | null =
    body.role === "store" || body.role === "distributor" ? body.role : null;
  const loginId = checkLoginId(body.login_id);
  const password = typeof body.password === "string" ? body.password : "";
  if (!role) return NextResponse.json({ error: "invalid_role" }, { status: 400 });
  if (!loginId || password === "" || password.length > 128) {
    return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });
  }

  const result = await signIn(role, loginId, password);
  if (!result.ok) {
    if (result.reason === "server") return NextResponse.json({ error: "server" }, { status: 500 });
    return NextResponse.json(
      { error: result.reason === "locked" ? "locked" : "invalid_credentials" },
      { status: result.reason === "locked" ? 429 : 401 },
    );
  }

  const response = NextResponse.json({ ok: true, name: result.session.name });
  response.cookies.set(SESSION_COOKIE[role], await signSession(result.session, env().SESSION_SECRET), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return response;
}
