import { describe, expect, it } from "vitest";
import {
  addedLines,
  filledSecrets,
  findSecrets,
  isEnvFile,
  secretsIn,
} from "../scripts/check-staged.mjs";

// Key-shaped strings are assembled here, so this file never contains one
// and the commit check does not stop its own tests.
const fake = (prefix: string, length = 40) => prefix + "a1B2".repeat(length / 4);

describe("isEnvFile", () => {
  it("allows only the template", () => {
    expect(isEnvFile(".env.example")).toBe(false);
    expect(isEnvFile(".env")).toBe(true);
    expect(isEnvFile(".env.local")).toBe(true);
    expect(isEnvFile("apps/web/.env.production")).toBe(true);
  });

  it("ignores files that only mention env in their name", () => {
    expect(isEnvFile("lib/env.ts")).toBe(false);
    expect(isEnvFile("tests/env.test.ts")).toBe(false);
  });
});

describe("filledSecrets", () => {
  it("accepts a template with names only", () => {
    const template = "SARVAM_API_KEY=\nSESSION_SECRET=\nSEED_STORE_LOGIN=ramesh\nSUPABASE_URL=\n";
    expect(filledSecrets(template)).toEqual([]);
  });

  it("names every secret that has been given a value", () => {
    const template = `SARVAM_API_KEY=${fake("x")}\nSEED_STORE_PASSWORD="hunter"\nSEED_STORE_LOGIN=ramesh\n`;
    expect(filledSecrets(template)).toEqual(["SARVAM_API_KEY", "SEED_STORE_PASSWORD"]);
  });

  it("looks inside commented lines too", () => {
    expect(filledSecrets(`# WHATSAPP_TOKEN=${fake("x")}\n# WHATSAPP_TOKEN=\n`)).toEqual(["WHATSAPP_TOKEN"]);
  });
});

describe("secretsIn", () => {
  it("keeps secrets long enough to search for, without their quotes", () => {
    const value = fake("local-");
    const env = `ANTHROPIC_API_KEY="${value}"\nDEMO_PASSCODE=1234\nSUPABASE_URL=https://example.supabase.co\n`;
    expect(secretsIn(env)).toEqual([{ name: "ANTHROPIC_API_KEY", value }]);
  });
});

describe("addedLines", () => {
  it("reads added lines with their file and line number", () => {
    const diff = [
      "diff --git a/notes.md b/notes.md",
      "--- a/notes.md",
      "+++ b/notes.md",
      "@@ -4,0 +5,2 @@ heading",
      "+first",
      "+second",
      "diff --git a/old.txt b/old.txt",
      "--- a/old.txt",
      "+++ /dev/null",
      "@@ -1 +0,0 @@",
      "-gone",
    ].join("\n");
    expect(addedLines(diff)).toEqual([
      { file: "notes.md", line: 5, text: "first" },
      { file: "notes.md", line: 6, text: "second" },
    ]);
  });
});

describe("findSecrets", () => {
  const line = (text: string) => [{ file: "notes.md", line: 3, text }];

  it("finds a value from this machine's .env.local, and names it without repeating it", () => {
    const value = fake("local-");
    const found = findSecrets(line(`token: ${value}`), [{ name: "SARVAM_API_KEY", value }]);
    expect(found).toEqual([
      { file: "notes.md", line: 3, what: "contains the value of SARVAM_API_KEY from your .env.local" },
    ]);
    expect(JSON.stringify(found)).not.toContain(value);
  });

  it("finds well-known key shapes", () => {
    expect(findSecrets(line(`key = "${fake("sk-ant-")}"`))[0].what).toBe("looks like an Anthropic API key");
    expect(findSecrets(line(fake("sb_secret_")))[0].what).toBe("looks like a Supabase secret key");
    expect(findSecrets(line(fake("ghp_")))[0].what).toBe("looks like a GitHub token");
    expect(findSecrets(line("-----BEGIN " + "RSA PRIVATE KEY-----"))[0].what).toBe("looks like a private key");
  });

  it("leaves ordinary lines and test placeholders alone", () => {
    expect(findSecrets(line('SUPABASE_SECRET_KEY: "sb_secret_test",'))).toEqual([]);
    expect(findSecrets(line("const total = lines.length;"))).toEqual([]);
    expect(findSecrets(line("ANTHROPIC_API_KEY="))).toEqual([]);
  });
});
