import fs from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The hackathon starts the app from this repository with one command and no
 * keys (README, "Run with Docker"). These checks keep the files it relies on
 * from drifting. The real proof is `docker compose up --build` on a fresh clone.
 */
const read = (path: string) => fs.readFileSync(path, "utf8");

describe("the Docker setup", () => {
  const compose = read("docker-compose.yml");

  it("publishes the app on port 3000", () => {
    expect(compose).toMatch(/ports:\s*\n\s*- "3000:3000"/);
  });

  it("asks for no key: every vendor key and sign-in setting is optional and empty by default", () => {
    for (const key of ["SARVAM_API_KEY", "ANTHROPIC_API_KEY", "ANTHROPIC_WORKSPACE_ID", "SESSION_SECRET", "DEMO_PASSCODE"]) {
      expect(compose).toContain(`${key}: \${${key}:-}`);
    }
    // Compose reads .env by itself when it exists; nothing may require one.
    expect(compose).not.toMatch(/env_file:/);
  });

  it("keeps keys out of every image", () => {
    const ignored = read(".dockerignore").split("\n").map((line) => line.trim());
    expect(ignored).toContain(".env*");
    expect(ignored).toContain("!.env.example");
  });

  it("starts the server that the standalone build produces", () => {
    const dockerfile = read("Dockerfile");
    expect(dockerfile).toContain("BUILD_STANDALONE=1");
    expect(dockerfile).toContain('CMD ["node", "docker/start.mjs"]');
    expect(read("next.config.ts")).toContain('process.env.BUILD_STANDALONE === "1" ? "standalone"');
  });

  it("lists every setting in .env.example, with no values", () => {
    const example = read(".env.example");
    for (const key of ["SARVAM_API_KEY", "SUPABASE_URL", "SUPABASE_SECRET_KEY", "ANTHROPIC_API_KEY", "SESSION_SECRET", "DEMO_PASSCODE"]) {
      expect(example).toMatch(new RegExp(`^${key}=$`, "m"));
    }
  });

  it("makes a session secret for the run when only the code is given", () => {
    const start = read("docker/start.mjs");
    expect(start).toContain("process.env.DEMO_PASSCODE && !process.env.SESSION_SECRET");
  });
});
