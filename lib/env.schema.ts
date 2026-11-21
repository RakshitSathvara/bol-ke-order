import { z } from "zod";

/**
 * Every server-side environment variable the app reads.
 * Checked at build time (next.config.ts) and again on first use (lib/env.ts),
 * so a missing key fails the deploy and not the demo.
 *
 * This file has no "server-only" import so that next.config.ts and tests can use it.
 */
export const envSchema = z.object({
  // Speech-to-text and text-to-speech
  SARVAM_API_KEY: z.string().min(1),

  // Database and storage. The secret key bypasses row-level security: server only.
  SUPABASE_URL: z.url(),
  SUPABASE_SECRET_KEY: z.string().min(1),

  // Signs session cookies for both sites. 32+ random characters; changing it
  // signs everyone out.
  SESSION_SECRET: z.string().min(32),

  // Declared now, required by later plans (parsing, WhatsApp send).
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  // Only needed when the key is not scoped to a single workspace.
  ANTHROPIC_WORKSPACE_ID: z.string().min(1).optional(),
  WHATSAPP_TOKEN: z.string().min(1).optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().min(1).optional(),
});

export type Env = z.infer<typeof envSchema>;

/** Parses the given variables, or throws an error that names the bad ones and no values. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const names = [
      ...new Set(result.error.issues.map((issue) => issue.path.join("."))),
    ];
    throw new Error(
      `Missing or invalid environment variables: ${names.join(", ")}. See .env.example.`,
    );
  }
  return result.data;
}
