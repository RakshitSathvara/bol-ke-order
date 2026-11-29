import { z } from "zod";

/**
 * Every server-side environment variable the app reads.
 *
 * Vendor keys are optional, so the app starts and shows its screens without
 * them (the Docker setup runs with none). A feature that needs a missing key
 * says so on screen instead. On Vercel the build still requires the speech key
 * (next.config.ts), so the live site cannot be deployed without voice.
 *
 * This file has no "server-only" import so that next.config.ts and tests can use it.
 */

/** An empty value counts as not set: Docker Compose passes "" for a key left out of .env. */
const optional = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().min(1).optional(),
);

export const envSchema = z.object({
  // Speech-to-text and text-to-speech. Without it the order screen says voice is off.
  SARVAM_API_KEY: optional,

  // Database and storage. The secret key bypasses row-level security: server only.
  SUPABASE_URL: z.url(),
  SUPABASE_SECRET_KEY: z.string().min(1),

  // Signs session cookies for both sites. 32+ random characters; changing it
  // signs everyone out.
  SESSION_SECRET: z.string().min(32),

  // Order understanding. Without it spoken words are not turned into lines.
  ANTHROPIC_API_KEY: optional,
  // Only needed when the key is not scoped to a single workspace.
  ANTHROPIC_WORKSPACE_ID: optional,
  WHATSAPP_TOKEN: optional,
  WHATSAPP_PHONE_NUMBER_ID: optional,
});

export type Env = z.infer<typeof envSchema>;

export type ParseOptions = {
  /** Also require the keys a production deploy must have (the speech key). */
  requireVendorKeys?: boolean;
};

/** Parses the given variables, or throws an error that names the bad ones and no values. */
export function parseEnv(
  source: Record<string, string | undefined>,
  { requireVendorKeys = false }: ParseOptions = {},
): Env {
  const result = envSchema.safeParse(source);
  const names = result.success
    ? []
    : [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];
  if (requireVendorKeys && result.success && !result.data.SARVAM_API_KEY) {
    names.push("SARVAM_API_KEY");
  }
  if (names.length > 0 || !result.success) {
    throw new Error(
      `Missing or invalid environment variables: ${names.join(", ")}. See .env.example.`,
    );
  }
  return result.data;
}
