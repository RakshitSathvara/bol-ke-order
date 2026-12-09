import "server-only";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { afterWrongCode, codeMatches, codesLeft, isLocked, type SignInSettings } from "./passcode";
import { SEEN_COOKIE, SESSION_COOKIE, seenCookieOptions, sessionCookieOptions, signSession, type Site } from "./session";

/**
 * Signing in with a phone number and a one-time code (Plan 04, step 4). The
 * account is made on the first right code, before its shop or business
 * exists. A number is a shop or a distributor, never both (decision 6).
 */

type AccountRow = {
  id: string;
  role: Site;
  login_id: string;
  shop_id: string | null;
  distributor_id: string | null;
  failed_attempts: number;
  locked_until: string | null;
};

const COLUMNS = "id, role, login_id, shop_id, distributor_id, failed_attempts, locked_until";

export type SignInRefusal =
  /** The number is already the other site's (decision 6). */
  | { error: "other_site"; site: Site }
  /** Five wrong codes in a row: fifteen minutes' wait. */
  | { error: "locked" }
  | { error: "wrong_code"; left: number | null }
  /** Too many wrong codes for new numbers on this server just now. */
  | { error: "busy" }
  | { error: "server" };

async function findAccount(phone: string): Promise<AccountRow | null | "server"> {
  const { data, error } = await db().from("accounts").select(COLUMNS).eq("login_id", phone).maybeSingle();
  if (error) return "server";
  return (data as AccountRow | null) ?? null;
}

/** Whether this number may ask for a code on this site, before a code is typed. */
export async function canAskForCode(site: Site, phone: string): Promise<{ ok: true } | SignInRefusal> {
  const account = await findAccount(phone);
  if (account === "server") return { error: "server" };
  if (account && account.role !== site) return { error: "other_site", site: account.role };
  if (account && isLocked(account.locked_until)) return { error: "locked" };
  return { ok: true };
}

/**
 * A number with no account has nothing to lock, so wrong codes for new
 * numbers are counted here instead, per server: past this many a minute, they
 * wait. With one code for everyone, this is what keeps the code from being
 * guessed through new numbers.
 */
const NEW_NUMBER_WRONG_CODES_PER_MINUTE = 30;
let newNumberMisses: number[] = [];

function newNumbersBusy(now: number): boolean {
  newNumberMisses = newNumberMisses.filter((at) => now - at < 60_000);
  return newNumberMisses.length >= NEW_NUMBER_WRONG_CODES_PER_MINUTE;
}

export type SignedIn = { accountId: string; created: boolean };

/** Checks the code for this number and site; makes the account on the first right code. */
export async function signInWithCode(
  site: Site,
  phone: string,
  code: unknown,
  settings: SignInSettings,
  now = Date.now(),
  retried = false,
): Promise<{ ok: true; account: SignedIn } | SignInRefusal> {
  const account = await findAccount(phone);
  if (account === "server") return { error: "server" };
  if (account && account.role !== site) return { error: "other_site", site: account.role };

  if (!account) {
    if (newNumbersBusy(now)) return { error: "busy" };
    if (!codeMatches(code, settings.passcode)) {
      newNumberMisses.push(now);
      return { error: "wrong_code", left: null };
    }
    const created = await db()
      .from("accounts")
      .insert({ role: site, login_id: phone, last_login_at: new Date(now).toISOString() })
      .select("id")
      .single();
    if (created.error) {
      // Made a moment ago by the same number on another tab: sign in to that one.
      if (created.error.code === "23505" && !retried) return signInWithCode(site, phone, code, settings, now, true);
      return { error: "server" };
    }
    return { ok: true, account: { accountId: created.data.id, created: true } };
  }

  if (isLocked(account.locked_until, now)) return { error: "locked" };
  if (!codeMatches(code, settings.passcode)) {
    const counters = afterWrongCode(account.failed_attempts, now);
    const saved = await db().from("accounts").update(counters).eq("id", account.id);
    if (saved.error) return { error: "server" };
    return counters.locked_until ? { error: "locked" } : { error: "wrong_code", left: codesLeft(counters.failed_attempts) };
  }
  const saved = await db()
    .from("accounts")
    .update({ failed_attempts: 0, locked_until: null, last_login_at: new Date(now).toISOString() })
    .eq("id", account.id);
  if (saved.error) return { error: "server" };
  return { ok: true, account: { accountId: account.id, created: false } };
}

/** Whether this account's shop or business has finished its first-time setup. */
export async function setupDone(site: Site, accountId: string): Promise<boolean | null> {
  const account = await db().from("accounts").select("shop_id, distributor_id").eq("id", accountId).maybeSingle();
  if (account.error || !account.data) return null;
  const ownId = site === "store" ? account.data.shop_id : account.data.distributor_id;
  if (!ownId) return false;
  const own = await db()
    .from(site === "store" ? "shops" : "distributors")
    .select("setup_done_at")
    .eq("id", ownId)
    .maybeSingle();
  if (own.error) return null;
  return Boolean(own.data?.setup_done_at);
}

/**
 * Sets this site's session cookie, and the plain cookie that says this
 * device has signed in here (lib/auth/session.ts). Route handlers only.
 */
export async function startSession(
  site: Site,
  accountId: string,
  ready: boolean,
  secret: string,
  secure: boolean,
): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE[site], signSession({ accountId, site, ready }, secret), sessionCookieOptions(secure));
  jar.set(SEEN_COOKIE[site], "1", seenCookieOptions(secure));
}

/** Signs this browser out of one site. The device still counts as having signed in. */
export async function endSession(site: Site, secure: boolean): Promise<void> {
  (await cookies()).set(SESSION_COOKIE[site], "", { ...sessionCookieOptions(secure), maxAge: 0 });
}
