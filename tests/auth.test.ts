import { describe, expect, it } from "vitest";
import { accessFor, originAllowed } from "@/lib/auth/access";
import { hashPassword, verifyPassword } from "@/lib/auth/password.mjs";
import {
  SESSION_TTL_SECONDS,
  secureCookies,
  signSession,
  verifySession,
  type Session,
} from "@/lib/auth/session";
import { checkLoginId, checkPassword } from "@/lib/auth/validate";

describe("passwords", () => {
  it("verifies the right password and only the right one", () => {
    const stored = hashPassword("kirana-mandi-4821");
    expect(verifyPassword("kirana-mandi-4821", stored)).toBe(true);
    expect(verifyPassword("kirana-mandi-4822", stored)).toBe(false);
    expect(verifyPassword("", stored)).toBe(false);
  });

  it("never stores the password, and salts every hash differently", () => {
    const first = hashPassword("same-password");
    const second = hashPassword("same-password");
    expect(first).toMatch(/^scrypt\$\d+\$\d+\$\d+\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(first).not.toContain("same-password");
    expect(first).not.toBe(second);
    expect(verifyPassword("same-password", second)).toBe(true);
  });

  it("refuses a stored value that is not one of ours", () => {
    expect(verifyPassword("x", "")).toBe(false);
    expect(verifyPassword("x", "plain-text-password")).toBe(false);
    expect(verifyPassword("x", "scrypt$abc$8$1$c2FsdA==$aGFzaA==")).toBe(false);
  });
});

const SECRET = "a-test-secret-that-is-long-enough-000";
const store: Omit<Session, "exp"> = {
  accountId: "acc-1",
  role: "store",
  loginId: "ramesh",
  name: "Ramesh Kirana Store",
  shopId: "shop-1",
  distributorId: "dist-1",
};
const distributor: Omit<Session, "exp"> = { ...store, role: "distributor", loginId: "gupta", shopId: null };

describe("sessions", () => {
  it("round-trips a session for its own site", async () => {
    const now = Date.UTC(2026, 10, 21);
    const token = await signSession(store, SECRET, now);
    const session = await verifySession(token, "store", SECRET, now + 1000);
    expect(session).toMatchObject(store);
    expect(session?.exp).toBe(Math.floor(now / 1000) + SESSION_TTL_SECONDS);
  });

  it("a store login does not open the distributor site, nor the other way round", async () => {
    expect(await verifySession(await signSession(store, SECRET), "distributor", SECRET)).toBeNull();
    expect(await verifySession(await signSession(distributor, SECRET), "store", SECRET)).toBeNull();
    expect(await verifySession(await signSession(distributor, SECRET), "distributor", SECRET)).toMatchObject({
      role: "distributor",
    });
  });

  it("rejects an expired token", async () => {
    const then = Date.UTC(2026, 10, 1);
    const token = await signSession(store, SECRET, then);
    expect(await verifySession(token, "store", SECRET, then + (SESSION_TTL_SECONDS + 1) * 1000)).toBeNull();
  });

  it("rejects a token signed with another secret, or altered after signing", async () => {
    const token = await signSession(store, SECRET);
    expect(await verifySession(token, "store", "a-different-secret-that-is-long-enough")).toBeNull();

    // Change the payload to another shop and keep the old signature.
    const [, signature] = token.split(".");
    const forged = btoa(JSON.stringify({ ...store, shopId: "someone-elses-shop", exp: 9999999999 }))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    expect(await verifySession(`${forged}.${signature}`, "store", SECRET)).toBeNull();
  });

  it("rejects junk", async () => {
    for (const junk of [undefined, "", "abc", "a.b.c", "not base64!.sig"]) {
      expect(await verifySession(junk, "store", SECRET)).toBeNull();
    }
  });
});

describe("secureCookies", () => {
  it("keeps the session cookie HTTPS-only in production", () => {
    expect(secureCookies({ NODE_ENV: "production" })).toBe(true);
    expect(secureCookies({ NODE_ENV: "development" })).toBe(false);
  });

  it("lets a local copy on plain http switch it off, and only with an explicit false", () => {
    expect(secureCookies({ NODE_ENV: "production", SESSION_COOKIE_SECURE: "false" })).toBe(false);
    expect(secureCookies({ NODE_ENV: "production", SESSION_COOKIE_SECURE: "0" })).toBe(true);
    expect(secureCookies({ NODE_ENV: "production", SESSION_COOKIE_SECURE: "" })).toBe(true);
  });
});

describe("accessFor", () => {
  it.each([
    ["/", { kind: "public" }],
    ["/api/auth/login", { kind: "public" }],
    ["/api/auth/logout", { kind: "public" }],
    ["/api/health", { kind: "public" }],
    ["/store/login", { kind: "login", role: "store" }],
    ["/distributor/login", { kind: "login", role: "distributor" }],
    ["/store", { kind: "portal", role: "store", api: false }],
    ["/store/order", { kind: "portal", role: "store", api: false }],
    ["/api/store/stt", { kind: "portal", role: "store", api: true }],
    ["/api/store/orders/123/send", { kind: "portal", role: "store", api: true }],
    ["/distributor", { kind: "portal", role: "distributor", api: false }],
    ["/distributor/orders", { kind: "portal", role: "distributor", api: false }],
    ["/api/distributor/shops", { kind: "portal", role: "distributor", api: true }],
  ])("%s", (pathname, expected) => {
    expect(accessFor(pathname)).toEqual(expected);
  });

  it("is not fooled by look-alike paths", () => {
    expect(accessFor("/storefront")).toEqual({ kind: "public" });
    expect(accessFor("/api/storeroom")).toEqual({ kind: "public" });
    expect(accessFor("/store/login/extra")).toEqual({ kind: "portal", role: "store", api: false });
  });
});

describe("originAllowed", () => {
  it("allows the same origin and requests with no Origin header", () => {
    expect(originAllowed("https://app.example.com", "app.example.com")).toBe(true);
    expect(originAllowed("http://localhost:3000", "localhost:3000")).toBe(true);
    expect(originAllowed(null, "app.example.com")).toBe(true);
  });

  it("rejects another origin or a malformed one", () => {
    expect(originAllowed("https://evil.example", "app.example.com")).toBe(false);
    expect(originAllowed("https://app.example.com.evil.example", "app.example.com")).toBe(false);
    expect(originAllowed("null", "app.example.com")).toBe(false);
    expect(originAllowed("https://app.example.com", null)).toBe(false);
  });
});

describe("login ids and passwords", () => {
  it("tidies a login id", () => {
    expect(checkLoginId("  Ramesh.Kirana ")).toBe("ramesh.kirana");
    expect(checkLoginId("shop-07_a")).toBe("shop-07_a");
  });

  it.each(["ab", "a b c", "ramesh@shop", "-leading", "x".repeat(33), 42, null])(
    "rejects the login id %s",
    (input) => {
      expect(checkLoginId(input)).toBeNull();
    },
  );

  it("wants a password of 8 to 128 characters", () => {
    expect(checkPassword("12345678")).toBe("12345678");
    expect(checkPassword("1234567")).toBeNull();
    expect(checkPassword("x".repeat(129))).toBeNull();
    expect(checkPassword(12345678)).toBeNull();
  });
});
