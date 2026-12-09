import { NextResponse } from "next/server";
import { setupDone, signInWithCode, startSession } from "@/lib/auth/accounts";
import { signIn } from "@/lib/auth/guard";
import { isSite, refusalResponse, secureRequest, signInOff } from "@/lib/auth/http";
import { normalizePhone } from "@/lib/auth/phone";
import { readJson } from "@/lib/shop/http";

export const maxDuration = 10;

/**
 * POST /api/auth/verify { site, phone, code } -> { next }
 *
 * Checks the code, makes the account on a number's first visit, sets the
 * session cookie and says where to go: the setup until it is done, then the
 * site. A wrong code answers 401 with how many tries are left; the fifth in a
 * row locks the account for fifteen minutes (429).
 */
export async function POST(request: Request) {
  const settings = signIn();
  if (!settings) return signInOff();
  const body = (await readJson(request)) as { site?: unknown; phone?: unknown; code?: unknown } | null;
  if (!isSite(body?.site)) return NextResponse.json({ error: "invalid_site" }, { status: 400 });
  const site = body.site;
  const phone = normalizePhone(body.phone);
  if (!phone) return NextResponse.json({ error: "invalid_phone" }, { status: 400 });

  const result = await signInWithCode(site, phone, body.code, settings);
  if (!("ok" in result)) return refusalResponse(result);

  const done = await setupDone(site, result.account.accountId);
  if (done === null) return NextResponse.json({ error: "server" }, { status: 500 });
  await startSession(site, result.account.accountId, done, settings.secret, secureRequest(request));
  return NextResponse.json({ next: done ? `/${site}` : `/${site}/setup` });
}
