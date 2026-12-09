import { NextResponse } from "next/server";
import { startSession } from "@/lib/auth/accounts";
import { signIn, signedInAccount, unauthorized } from "@/lib/auth/guard";
import { secureRequest } from "@/lib/auth/http";
import { setupErrorResponse } from "@/lib/setup/http";
import { finishStoreSetup } from "@/lib/setup/store";

export const maxDuration = 10;

/**
 * POST /api/store/setup/done -> { next }: the setup is finished, so the
 * session cookie says so and every store page opens from now on.
 */
export async function POST(request: Request) {
  const settings = signIn();
  const account = await signedInAccount("store");
  if (!account || !settings) return unauthorized();
  try {
    await finishStoreSetup(account);
  } catch (error) {
    return setupErrorResponse(error);
  }
  await startSession("store", account.id, true, settings.secret, secureRequest(request));
  return NextResponse.json({ next: "/store" });
}
