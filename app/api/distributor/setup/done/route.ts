import { NextResponse } from "next/server";
import { startSession } from "@/lib/auth/accounts";
import { signIn, signedInAccount, unauthorized } from "@/lib/auth/guard";
import { secureRequest } from "@/lib/auth/http";
import { setupErrorResponse } from "@/lib/setup/http";
import { finishDistributorSetup } from "@/lib/setup/store";

export const maxDuration = 10;

/** POST /api/distributor/setup/done -> { next }: the setup is finished; the dashboard opens. */
export async function POST(request: Request) {
  const settings = signIn();
  const account = await signedInAccount("distributor");
  if (!account || !settings) return unauthorized();
  try {
    await finishDistributorSetup(account);
  } catch (error) {
    return setupErrorResponse(error);
  }
  await startSession("distributor", account.id, true, settings.secret, secureRequest(request));
  return NextResponse.json({ next: "/distributor" });
}
