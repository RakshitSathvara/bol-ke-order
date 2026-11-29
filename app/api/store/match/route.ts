import { NextResponse } from "next/server";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { supabaseMatchFn } from "@/lib/match/matcher";
import { splitPhrases } from "@/lib/match/phrases";

export const maxDuration = 10;

/**
 * POST /api/store/match { phrase }
 * -> { phrases: [{ phrase, candidates: [{ catalogue_item_id, label, score }] }] }
 *
 * For debugging the matcher against the signed-in shop's distributor and its
 * own words. `phrase` may be a whole transcript; it is split the same way
 * /api/store/parse splits it.
 */
export async function POST(request: Request) {
  const scope = await storeScope();
  if (!scope) return unauthorized();

  let body: { phrase?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const { phrase } = body;
  if (typeof phrase !== "string" || phrase.trim() === "" || phrase.length > 1000) {
    return NextResponse.json({ error: "invalid_phrase" }, { status: 400 });
  }

  const match = supabaseMatchFn(
    db(),
    scope.distributors.map((distributor) => distributor.id),
    scope.shopId,
  );
  try {
    const phrases = await Promise.all(
      splitPhrases(phrase).map(async (part) => ({
        phrase: part,
        candidates: await match(part),
      })),
    );
    return NextResponse.json({ phrases });
  } catch {
    console.error("match: catalogue match failed");
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
