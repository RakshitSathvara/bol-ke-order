import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env.schema";

const valid = {
  SARVAM_API_KEY: "sk_test",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_test",
  SESSION_SECRET: "a-test-secret-that-is-long-enough-000",
};

describe("parseEnv", () => {
  it("accepts a complete environment", () => {
    expect(parseEnv(valid).SUPABASE_URL).toBe("https://example.supabase.co");
  });

  it("leaves later-plan keys optional", () => {
    expect(parseEnv(valid).ANTHROPIC_API_KEY).toBeUndefined();
  });

  it("names every missing variable and no values", () => {
    const attempt = () =>
      parseEnv({ SUPABASE_SECRET_KEY: "sb_secret_test", SESSION_SECRET: valid.SESSION_SECRET });
    expect(attempt).toThrow(/SARVAM_API_KEY/);
    expect(attempt).toThrow(/SUPABASE_URL/);
    expect(attempt).not.toThrow(/sb_secret_test/);
  });

  it("rejects an empty key, a bad URL and a short session secret", () => {
    expect(() => parseEnv({ ...valid, SARVAM_API_KEY: "" })).toThrow(/SARVAM_API_KEY/);
    expect(() => parseEnv({ ...valid, SUPABASE_URL: "not a url" })).toThrow(/SUPABASE_URL/);
    expect(() => parseEnv({ ...valid, SESSION_SECRET: "too-short" })).toThrow(/SESSION_SECRET/);
  });
});
