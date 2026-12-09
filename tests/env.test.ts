import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env.schema";

const valid = {
  SARVAM_API_KEY: "sk_test",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_test",
};

describe("parseEnv", () => {
  it("accepts a complete environment", () => {
    expect(parseEnv(valid).SUPABASE_URL).toBe("https://example.supabase.co");
  });

  it("leaves vendor keys optional, so the app starts without them", () => {
    const noKeys: Record<string, string> = { ...valid };
    delete noKeys.SARVAM_API_KEY;
    expect(parseEnv(noKeys).SARVAM_API_KEY).toBeUndefined();
    expect(parseEnv(valid).ANTHROPIC_API_KEY).toBeUndefined();
  });

  it("counts an empty key as not set, as Docker Compose passes one", () => {
    const parsed = parseEnv({ ...valid, SARVAM_API_KEY: "", ANTHROPIC_API_KEY: "", ANTHROPIC_WORKSPACE_ID: "" });
    expect(parsed.SARVAM_API_KEY).toBeUndefined();
    expect(parsed.ANTHROPIC_API_KEY).toBeUndefined();
    expect(parsed.ANTHROPIC_WORKSPACE_ID).toBeUndefined();
  });

  it("requires the speech key for a production deploy", () => {
    expect(() => parseEnv({ ...valid, SARVAM_API_KEY: "" }, { requireVendorKeys: true })).toThrow(
      /SARVAM_API_KEY/,
    );
    expect(parseEnv(valid, { requireVendorKeys: true }).SARVAM_API_KEY).toBe("sk_test");
  });

  it("names every missing variable and no values", () => {
    const attempt = () => parseEnv({ SUPABASE_SECRET_KEY: "sb_secret_test" }, { requireVendorKeys: true });
    expect(attempt).toThrow(/SUPABASE_URL/);
    expect(attempt).not.toThrow(/sb_secret_test/);
  });

  it("rejects a bad URL", () => {
    expect(() => parseEnv({ ...valid, SUPABASE_URL: "not a url" })).toThrow(/SUPABASE_URL/);
  });
});

describe("the sign-in settings", () => {
  // Placeholders only: never the real code or secret.
  const secret = "test-secret-that-is-at-least-32-characters";

  it("leaves both optional, so sign-in is off and Docker needs no keys", () => {
    const parsed = parseEnv({ ...valid, SESSION_SECRET: "", DEMO_PASSCODE: "" });
    expect(parsed.SESSION_SECRET).toBeUndefined();
    expect(parsed.DEMO_PASSCODE).toBeUndefined();
  });

  it("needs SESSION_SECRET when DEMO_PASSCODE is set", () => {
    expect(() => parseEnv({ ...valid, DEMO_PASSCODE: "000000" })).toThrow(/SESSION_SECRET/);
    expect(parseEnv({ ...valid, DEMO_PASSCODE: "000000", SESSION_SECRET: secret }).DEMO_PASSCODE).toBe("000000");
  });

  it("refuses a short secret or a code that is not 4 to 8 digits, without printing either", () => {
    expect(() => parseEnv({ ...valid, SESSION_SECRET: "too-short" })).toThrow(/SESSION_SECRET/);
    expect(() => parseEnv({ ...valid, SESSION_SECRET: "too-short" })).not.toThrow(/too-short/);
    expect(() => parseEnv({ ...valid, SESSION_SECRET: secret, DEMO_PASSCODE: "12ab" })).toThrow(/DEMO_PASSCODE/);
    expect(() => parseEnv({ ...valid, SESSION_SECRET: secret, DEMO_PASSCODE: "123" })).toThrow(/DEMO_PASSCODE/);
  });
});
