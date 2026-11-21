import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The phrase set calls the real model, so it is kept out of `npm test` and CI.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    include: ["tests/eval/**/*.eval.ts"],
    environment: "node",
  },
});
