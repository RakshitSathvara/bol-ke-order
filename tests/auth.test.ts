import { describe, expect, it } from "vitest";
import { originAllowed, pageRedirect, siteOf, whoIsAsking, type Asking } from "@/lib/auth/access";
import { signSession } from "@/lib/auth/session";
import nextConfig from "../next.config";

// Placeholders only (CONTRIBUTING, rule 1).
const settings = { secret: "test-secret-that-is-at-least-32-characters", passcode: "000000" };
const now = Date.UTC(2026, 11, 9);
const token = (ready: boolean, site: "store" | "distributor" = "store") =>
  signSession({ accountId: "account-1", site, ready }, settings.secret, now);

describe("old addresses", () => {
  it("leaves the sign-in pages to the app, and the old order page leads home", async () => {
    expect(await nextConfig.redirects?.()).toEqual([
      { source: "/store/order", destination: "/store", permanent: false },
    ]);
  });
});

describe("whoIsAsking", () => {
  it("gives a valid session its own account", () => {
    const asking = whoIsAsking("store", { session: token(true) }, settings, now);
    expect(asking).toMatchObject({ kind: "account", session: { accountId: "account-1", ready: true } });
  });

  it("gives the demo to a visitor with no session who never signed in here", () => {
    expect(whoIsAsking("store", {}, settings, now)).toEqual({ kind: "demo" });
  });

  it("never gives the demo to a device that signed in before, or a session that ran out", () => {
    expect(whoIsAsking("store", { seen: "1" }, settings, now)).toEqual({ kind: "signed_out" });
    const later = now + 91 * 86_400_000;
    expect(whoIsAsking("store", { session: token(true) }, settings, later)).toEqual({ kind: "signed_out" });
    expect(whoIsAsking("store", { session: "forged.value" }, settings, now)).toEqual({ kind: "signed_out" });
  });

  it("keeps each site's session to that site", () => {
    expect(whoIsAsking("distributor", { session: token(true, "store") }, settings, now)).toEqual({ kind: "signed_out" });
  });

  it("puts everyone in the demo while sign-in is off", () => {
    expect(whoIsAsking("store", { session: token(true), seen: "1" }, null, now)).toEqual({ kind: "demo" });
  });
});

describe("pageRedirect", () => {
  const account = (ready: boolean): Asking => ({
    kind: "account",
    session: { accountId: "account-1", site: "store", ready, exp: now / 1000 + 60 },
  });
  const demo: Asking = { kind: "demo" };
  const signedOut: Asking = { kind: "signed_out" };

  it("knows each site's pages", () => {
    expect(siteOf("/store")).toBe("store");
    expect(siteOf("/store/orders")).toBe("store");
    expect(siteOf("/distributor/shops")).toBe("distributor");
    expect(siteOf("/storefront")).toBeNull();
    expect(siteOf("/")).toBeNull();
  });

  it("lets the demo in everywhere but the setup", () => {
    expect(pageRedirect("/store", demo)).toBeNull();
    expect(pageRedirect("/distributor/orders", demo)).toBeNull();
    expect(pageRedirect("/store/login", demo)).toBeNull();
    expect(pageRedirect("/store/setup", demo)).toBe("/store/login");
  });

  it("sends a device that signed in before to sign in", () => {
    expect(pageRedirect("/store", signedOut)).toBe("/store/login");
    expect(pageRedirect("/distributor/catalogue", signedOut)).toBe("/distributor/login");
    expect(pageRedirect("/store/login", signedOut)).toBeNull();
  });

  it("sends a signed-in account to its setup until it is done", () => {
    expect(pageRedirect("/store", account(false))).toBe("/store/setup");
    expect(pageRedirect("/store/shop", account(false))).toBe("/store/setup");
    expect(pageRedirect("/store/setup", account(false))).toBeNull();
    expect(pageRedirect("/store/login", account(false))).toBe("/store/setup");
  });

  it("lets a set-up account in, and past the sign-in page", () => {
    expect(pageRedirect("/store", account(true))).toBeNull();
    expect(pageRedirect("/store/setup", account(true))).toBeNull();
    expect(pageRedirect("/store/login", account(true))).toBe("/store");
  });

  it("leaves other pages alone", () => {
    expect(pageRedirect("/", signedOut)).toBeNull();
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
