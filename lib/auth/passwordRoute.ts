import "server-only";
import { NextResponse } from "next/server";
import { changePassword } from "./accounts";
import { checkPassword } from "./validate";

/** Shared body of both sites' "change my password" routes. */
export async function changePasswordResponse(
  accountId: string,
  request: Request,
): Promise<NextResponse> {
  const body = (await request.json().catch(() => null)) as
    | { current_password?: unknown; new_password?: unknown }
    | null;
  const current = typeof body?.current_password === "string" ? body.current_password : "";
  const next = checkPassword(body?.new_password);
  if (!next) {
    return NextResponse.json({ error: "invalid_field", field: "new_password" }, { status: 400 });
  }
  const result = await changePassword(accountId, current, next);
  if (result === "wrong_password") {
    return NextResponse.json({ error: "invalid_field", field: "current_password" }, { status: 400 });
  }
  if (result === "server") return NextResponse.json({ error: "server" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
