import "server-only";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "./password.mjs";
import type { Role, Session } from "./session";

/** Signing in, and changing or setting a password. */

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

// Checked when the login id does not exist, so an unknown id takes as long to
// refuse as a wrong password and the two cannot be told apart by timing.
const DUMMY_HASH = hashPassword("not-a-real-password");

type AccountRow = {
  id: string;
  role: Role;
  login_id: string;
  password_hash: string;
  display_name: string;
  shop_id: string | null;
  distributor_id: string;
  failed_attempts: number;
  locked_until: string | null;
};

const COLUMNS =
  "id, role, login_id, password_hash, display_name, shop_id, distributor_id, failed_attempts, locked_until";

export type LoginResult =
  | { ok: true; session: Omit<Session, "exp"> }
  | { ok: false; reason: "invalid" | "locked" | "server" };

/**
 * Checks a login id and password for one site. A wrong id and a wrong
 * password give the same answer. Five failures lock the account for a while.
 */
export async function signIn(role: Role, loginId: string, password: string): Promise<LoginResult> {
  const found = await db()
    .from("accounts")
    .select(COLUMNS)
    .eq("login_id", loginId)
    .eq("role", role)
    .maybeSingle();
  if (found.error) return { ok: false, reason: "server" };
  const account = found.data as AccountRow | null;

  if (!account) {
    verifyPassword(password, DUMMY_HASH);
    return { ok: false, reason: "invalid" };
  }
  if (account.locked_until && new Date(account.locked_until) > new Date()) {
    return { ok: false, reason: "locked" };
  }

  if (!verifyPassword(password, account.password_hash)) {
    const failures = account.failed_attempts + 1;
    const lock = failures >= MAX_FAILED_ATTEMPTS;
    await db()
      .from("accounts")
      .update({
        failed_attempts: lock ? 0 : failures,
        locked_until: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() : null,
      })
      .eq("id", account.id);
    return { ok: false, reason: lock ? "locked" : "invalid" };
  }

  await db()
    .from("accounts")
    .update({ failed_attempts: 0, locked_until: null, last_login_at: new Date().toISOString() })
    .eq("id", account.id);

  return {
    ok: true,
    session: {
      accountId: account.id,
      role: account.role,
      loginId: account.login_id,
      name: account.display_name,
      shopId: account.shop_id,
      distributorId: account.distributor_id,
    },
  };
}

/** Changes the signed-in account's own password; the current one must be given. */
export async function changePassword(
  accountId: string,
  current: string,
  next: string,
): Promise<"ok" | "wrong_password" | "server"> {
  const found = await db().from("accounts").select("password_hash").eq("id", accountId).maybeSingle();
  if (found.error || !found.data) return "server";
  if (!verifyPassword(current, found.data.password_hash)) return "wrong_password";
  const saved = await db()
    .from("accounts")
    .update({ password_hash: hashPassword(next), failed_attempts: 0, locked_until: null })
    .eq("id", accountId);
  return saved.error ? "server" : "ok";
}

export { hashPassword };
