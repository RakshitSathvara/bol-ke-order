import { createHash, timingSafeEqual } from "node:crypto";

/**
 * The one-time code (Plan 04, decision 4). Until codes go by SMS, one fixed
 * code works for every number: DEMO_PASSCODE, kept in .env.local and on
 * Vercel and nowhere in the repository. While that is so, every account is
 * demo data: knowing a phone number is enough to be that shop.
 *
 * Pure, so it is unit-tested. Tests use the placeholder 000000.
 */

export type SignInSettings = { secret: string; passcode: string };

/**
 * Sign-in is on when both settings are given, and off otherwise: then the
 * sign-in pages say so and the demo works as before. lib/env.schema.ts checks
 * the values; this only reads them, so proxy.ts can use it without failing a
 * request over a bad setting.
 */
export function signInSettings(source: {
  SESSION_SECRET?: string;
  DEMO_PASSCODE?: string;
}): SignInSettings | null {
  const secret = source.SESSION_SECRET ?? "";
  const passcode = source.DEMO_PASSCODE ?? "";
  return secret.length >= 32 && passcode !== "" ? { secret, passcode } : null;
}

const digest = (text: string) => createHash("sha256").update(text, "utf8").digest();

/** Compares what was typed with the code in constant time, whatever the lengths. */
export function codeMatches(typed: unknown, expected: string): boolean {
  if (typeof typed !== "string" || expected === "") return false;
  const code = typed.replace(/\s/g, "");
  return timingSafeEqual(digest(code), digest(expected));
}

export const MAX_WRONG_CODES = 5;
export const LOCK_MINUTES = 15;

export function isLocked(lockedUntil: string | null, now = Date.now()): boolean {
  return lockedUntil !== null && new Date(lockedUntil).getTime() > now;
}

/**
 * An account's counters after a wrong code: the fifth in a row locks it for
 * fifteen minutes and starts the count again.
 */
export function afterWrongCode(
  failedAttempts: number,
  now = Date.now(),
): { failed_attempts: number; locked_until: string | null } {
  const failures = failedAttempts + 1;
  if (failures < MAX_WRONG_CODES) return { failed_attempts: failures, locked_until: null };
  return { failed_attempts: 0, locked_until: new Date(now + LOCK_MINUTES * 60_000).toISOString() };
}

/** Wrong codes left before the lock, to show under the field. */
export function codesLeft(failedAttempts: number): number {
  return Math.max(0, MAX_WRONG_CODES - failedAttempts);
}
