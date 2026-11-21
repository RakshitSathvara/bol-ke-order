import { storeSession, unauthorized } from "@/lib/auth/guard";
import { changePasswordResponse } from "@/lib/auth/passwordRoute";

export const maxDuration = 10;

/** POST /api/store/account/password { current_password, new_password } -> { ok } */
export async function POST(request: Request) {
  const session = await storeSession();
  if (!session) return unauthorized();
  return changePasswordResponse(session.accountId, request);
}
