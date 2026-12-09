import { describe, expect, it } from "vitest";
import {
  LOCK_MINUTES,
  afterWrongCode,
  codeMatches,
  codesLeft,
  isLocked,
  signInSettings,
} from "@/lib/auth/passcode";
import { formatPhone, normalizePhone } from "@/lib/auth/phone";
import {
  SESSION_SECONDS,
  isHttps,
  readSession,
  seenCookieOptions,
  sessionCookieOptions,
  signSession,
} from "@/lib/auth/session";

// Placeholders only (CONTRIBUTING, rule 1): never the real code or secret.
const SECRET = "test-secret-that-is-at-least-32-characters";
const CODE = "000000";

describe("normalizePhone", () => {
  it("gives ten digits the country code", () => {
    expect(normalizePhone("9876543210")).toBe("+919876543210");
  });

  it("drops spaces, dashes and a leading 0, 91 or +91", () => {
    expect(normalizePhone("98765 43210")).toBe("+919876543210");
    expect(normalizePhone("+91 98765-43210")).toBe("+919876543210");
    expect(normalizePhone("098765 43210")).toBe("+919876543210");
    expect(normalizePhone("91 9876543210")).toBe("+919876543210");
  });

  it("refuses anything else", () => {
    for (const typed of ["", "12345", "98765432", "5876543210", "+44 7700 900123", "98765 4321x", "987654321012", null, 9876543210]) {
      expect(normalizePhone(typed), String(typed)).toBeNull();
    }
  });

  it("shows a number back in groups", () => {
    expect(formatPhone("+919876543210")).toBe("+91 98765 43210");
    expect(formatPhone("+15551234567")).toBe("+15551234567");
  });
});

describe("session cookies", () => {
  const now = Date.UTC(2026, 11, 9);
  const session = { accountId: "account-1", site: "store" as const, ready: false };

  it("reads back what it signed", () => {
    const token = signSession(session, SECRET, now);
    expect(readSession(token, "store", SECRET, now)).toEqual({
      ...session,
      exp: Math.floor(now / 1000) + SESSION_SECONDS,
    });
    expect(readSession(signSession({ ...session, ready: true }, SECRET, now), "store", SECRET, now)?.ready).toBe(true);
  });

  it("lasts 90 days", () => {
    const token = signSession(session, SECRET, now);
    expect(readSession(token, "store", SECRET, now + 89 * 86_400_000)).not.toBeNull();
    expect(readSession(token, "store", SECRET, now + 90 * 86_400_000)).toBeNull();
  });

  it("refuses the other site's cookie, another secret, and anything changed", () => {
    const token = signSession(session, SECRET, now);
    expect(readSession(token, "distributor", SECRET, now)).toBeNull();
    expect(readSession(token, "store", `${SECRET}-other`, now)).toBeNull();
    const [payload, signature] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ a: "account-2", s: "store", r: 1, e: Math.floor(now / 1000) + 60 }),
    ).toString("base64url");
    expect(readSession(`${forged}.${signature}`, "store", SECRET, now)).toBeNull();
    expect(readSession(`${payload}.${signature}x`, "store", SECRET, now)).toBeNull();
    expect(readSession(`${payload}.${signature}.more`, "store", SECRET, now)).toBeNull();
    expect(readSession("not-a-token", "store", SECRET, now)).toBeNull();
    expect(readSession(undefined, "store", SECRET, now)).toBeNull();
    expect(readSession(token, "store", "", now)).toBeNull();
  });

  it("is HttpOnly, SameSite=Lax, and Secure only over HTTPS", () => {
    expect(sessionCookieOptions(true)).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_SECONDS,
    });
    expect(sessionCookieOptions(false).secure).toBe(false);
    // The "signed in here before" cookie is plain: the demo link clears it from the page.
    expect(seenCookieOptions(true).httpOnly).toBe(false);
    expect(isHttps("https://bol-ke-order.vercel.app/api/auth/verify")).toBe(true);
    expect(isHttps("http://localhost:3000/api/auth/verify")).toBe(false);
  });
});

describe("the one-time code", () => {
  it("is on only with both settings", () => {
    expect(signInSettings({ SESSION_SECRET: SECRET, DEMO_PASSCODE: CODE })).toEqual({ secret: SECRET, passcode: CODE });
    expect(signInSettings({ SESSION_SECRET: SECRET })).toBeNull();
    expect(signInSettings({ DEMO_PASSCODE: CODE })).toBeNull();
    expect(signInSettings({ SESSION_SECRET: "short", DEMO_PASSCODE: CODE })).toBeNull();
    expect(signInSettings({})).toBeNull();
  });

  it("matches the code typed, spaces ignored, and nothing else", () => {
    expect(codeMatches("000000", CODE)).toBe(true);
    expect(codeMatches("000 000", CODE)).toBe(true);
    expect(codeMatches("000001", CODE)).toBe(false);
    expect(codeMatches("0000000", CODE)).toBe(false);
    expect(codeMatches("", CODE)).toBe(false);
    expect(codeMatches(0, CODE)).toBe(false);
    expect(codeMatches("000000", "")).toBe(false);
  });

  it("locks an account for fifteen minutes on the fifth wrong code", () => {
    const now = Date.UTC(2026, 11, 9, 10);
    expect(afterWrongCode(0, now)).toEqual({ failed_attempts: 1, locked_until: null });
    expect(afterWrongCode(3, now)).toEqual({ failed_attempts: 4, locked_until: null });
    const locked = afterWrongCode(4, now);
    expect(locked.failed_attempts).toBe(0);
    expect(isLocked(locked.locked_until, now + (LOCK_MINUTES - 1) * 60_000)).toBe(true);
    expect(isLocked(locked.locked_until, now + LOCK_MINUTES * 60_000)).toBe(false);
    expect(isLocked(null, now)).toBe(false);
    expect(codesLeft(3)).toBe(2);
  });
});
