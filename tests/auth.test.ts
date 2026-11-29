import { describe, expect, it } from "vitest";
import { originAllowed } from "@/lib/auth/access";
import nextConfig from "../next.config";

describe("no sign-in", () => {
  it("opens the shop's order page at the front door, and old addresses lead to their site", async () => {
    expect(await nextConfig.redirects?.()).toEqual([
      { source: "/", destination: "/store", permanent: false },
      { source: "/store/login", destination: "/store", permanent: false },
      { source: "/store/order", destination: "/store", permanent: false },
      { source: "/distributor/login", destination: "/distributor", permanent: false },
    ]);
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
