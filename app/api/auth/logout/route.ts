import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/session";

/** POST /api/auth/logout { role } -> signs this browser out of that one site. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { role?: unknown };
  if (body.role !== "store" && body.role !== "distributor") {
    return NextResponse.json({ error: "invalid_role" }, { status: 400 });
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE[body.role], "", { path: "/", maxAge: 0 });
  return response;
}
