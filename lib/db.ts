import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";

export const AUDIO_BUCKET = "audio";
export const PO_BUCKET = "po-pdfs";

let client: SupabaseClient | undefined;

/**
 * Server-side Supabase client using the secret key, which bypasses row-level security.
 * Route handlers are the only callers; the browser never talks to Supabase directly.
 */
export function db(): SupabaseClient {
  client ??= createClient(env().SUPABASE_URL, env().SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
