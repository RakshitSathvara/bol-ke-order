import { NextResponse } from "next/server";
import { canAskForCode } from "@/lib/auth/accounts";
import { signIn } from "@/lib/auth/guard";
import { isSite, refusalResponse, signInOff } from "@/lib/auth/http";
import { normalizePhone } from "@/lib/auth/phone";
import { readJson } from "@/lib/shop/http";

export const maxDuration = 10;

/**
 * POST /api/auth/code { site, phone } -> { phone, sent }
 *
 * Sends nothing yet: until codes go by SMS, the code is the fixed one
 * (Plan 04, decision 4), so `sent` is false. The route exists so the screens
 * do not change when SMS arrives. It already refuses a number that belongs to
 * the other site, or one locked after five wrong codes.
 */
export async function POST(request: Request) {
  if (!signIn()) return signInOff();
  const body = (await readJson(request)) as { site?: unknown; phone?: unknown } | null;
  if (!isSite(body?.site)) return NextResponse.json({ error: "invalid_site" }, { status: 400 });
  const phone = normalizePhone(body.phone);
  if (!phone) return NextResponse.json({ error: "invalid_phone" }, { status: 400 });

  const allowed = await canAskForCode(body.site, phone);
  if (!("ok" in allowed)) return refusalResponse(allowed);
  return NextResponse.json({ phone, sent: false });
}
