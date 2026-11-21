import { NextResponse, connection } from "next/server";
import { db } from "@/lib/db";
import { parseEnv } from "@/lib/env.schema";

export const maxDuration = 10;

/**
 * GET /api/health -> { ok, env, db }
 * Checks that the environment is complete and the database answers.
 * Vendor keys are only checked for presence here; a live key check is added
 * with the scheduled daily run.
 */
export async function GET() {
  // Always run at request time; never prerender a health answer.
  await connection();

  let envOk = true;
  try {
    parseEnv(process.env);
  } catch {
    envOk = false;
  }

  let dbOk = false;
  if (envOk) {
    try {
      const { error } = await db()
        .from("shops")
        .select("id", { count: "exact", head: true });
      dbOk = !error;
    } catch {
      dbOk = false;
    }
  }

  const ok = envOk && dbOk;
  return NextResponse.json({ ok, env: envOk, db: dbOk }, { status: ok ? 200 : 503 });
}
