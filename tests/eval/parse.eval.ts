/**
 * The phrase set: every prompt, model or threshold change is judged here.
 * Runs the real model, so it costs money (one short call per phrase) and needs
 * ANTHROPIC_API_KEY in .env.local. Run with: npm run eval
 * Set PARSE_MODEL=claude-haiku-5-5 to compare models.
 */
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { PARSE_MODEL } from "@/domain/prompts";
import type { OrderLine } from "@/domain/schema";
import { ParseError, claudeOrderParser, type CurrentLine } from "@/lib/adapters/parseOrder";
import { createClient } from "@supabase/supabase-js";
import { DEMO_DISTRIBUTOR_ID, DEMO_SECOND_DISTRIBUTOR_ID } from "@/domain/demo";
import {
  buildCandidates,
  matchUnresolved,
  supabaseMatchFn,
  type CandidateSet,
} from "@/lib/match/matcher";
import { validateParsedOrder } from "@/lib/parse/validate";
import phrases from "../phrases.json";
import { scorePhrase, type Phrase, type SlimLine } from "./score";

// Nine in ten: 27 of the first 30, and the same bar as the set grows.
const PASS_MARK = Math.ceil(phrases.length * 0.9);
const CONCURRENCY = 5;

function readEnv(name: string): string | undefined {
  if (process.env[name]) return process.env[name];
  try {
    const match = fs
      .readFileSync(".env.local", "utf8")
      .match(new RegExp(`^${name}=(.+)$`, "m"));
    return match?.[1].trim() || undefined;
  } catch {
    return undefined;
  }
}

const toLine = (line: SlimLine): CurrentLine => ({
  ...line,
  unit: line.unit as OrderLine["unit"],
  raw_phrase: "",
  needs_quantity: line.quantity === null,
  catalogue_item_id: null,
  confidence: 1,
  replaces_line_index: null,
});

const apiKey = readEnv("ANTHROPIC_API_KEY");
const workspaceId = readEnv("ANTHROPIC_WORKSPACE_ID");
const model = process.env.PARSE_MODEL ?? PARSE_MODEL;
const supabaseUrl = readEnv("SUPABASE_URL");
const supabaseKey = readEnv("SUPABASE_SECRET_KEY");
// With a database, phrases go through the real matcher first, as in the app.
const match =
  supabaseUrl && supabaseKey && process.env.EVAL_NO_CATALOGUE !== "1"
    ? supabaseMatchFn(
        createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } }),
        [DEMO_DISTRIBUTOR_ID, DEMO_SECOND_DISTRIBUTOR_ID],
      )
    : undefined;
const NO_CANDIDATES: CandidateSet = { candidates: {}, candidateIds: new Set() };
const thinking = process.env.PARSE_THINKING === "between_tools" ? "between_tools" : undefined;

if (!apiKey) {
  console.warn(
    "\nSKIPPED: no ANTHROPIC_API_KEY found. Add an uncommented ANTHROPIC_API_KEY=... line to .env.local.\n",
  );
}

describe.skipIf(!apiKey)(`parser phrase set (${model})`, () => {
  it(`passes at least ${PASS_MARK} of ${phrases.length}`, async () => {
    const parser = claudeOrderParser({ apiKey: apiKey!, workspaceId, model, thinking });
    const results: { id: number; ms: number; problems: string[] }[] = [];
    const queue = [...(phrases as Phrase[])];

    await Promise.all(
      Array.from({ length: CONCURRENCY }, async () => {
        for (let phrase = queue.shift(); phrase; phrase = queue.shift()) {
          const currentLines = (phrase.current_lines ?? []).map(toLine);
          const startedAt = performance.now();
          let problems: string[];
          try {
            const matched = match
              ? await buildCandidates(phrase.transcript, match)
              : NO_CANDIDATES;
            const parsed = await parser.parseOrder({
              transcript: phrase.transcript,
              currentLines,
              lastOrderLines: (phrase.last_order_lines ?? []).map(toLine),
              candidates: matched.candidates,
            });
            const validated = validateParsedOrder(parsed, {
              candidateIds: matched.candidateIds,
              currentLineCount: currentLines.length,
            });
            // As in the app: unmatched lines get a second look in the catalogue.
            const checked = match ? await matchUnresolved(validated, match) : validated;
            problems = scorePhrase(
              phrase.expect,
              checked,
              match !== undefined,
              phrase.expect_removes ?? [],
            );
          } catch (error) {
            const detail = error instanceof ParseError && error.detail ? `: ${error.detail}` : "";
            problems = [`call failed: ${error instanceof Error ? error.message : "unknown"}${detail}`];
          }
          results.push({ id: phrase.id, ms: Math.round(performance.now() - startedAt), problems });
        }
      }),
    );

    results.sort((a, b) => a.id - b.id);
    const passed = results.filter((result) => result.problems.length === 0).length;
    const times = results.map((result) => result.ms).sort((a, b) => a - b);
    const lines = [
      `${passed} of ${results.length} passed on ${model}${thinking ? ` (thinking: ${thinking})` : ""}, ${match ? "with" : "without"} catalogue`,
      `match + parse time: median ${times[Math.floor(times.length / 2)]} ms, slowest ${times[times.length - 1]} ms`,
      ...results
        .filter((result) => result.problems.length > 0)
        .map((result) => `  #${result.id}: ${result.problems.join("; ")}`),
    ];
    console.log(lines.join("\n"));
    if (process.env.EVAL_OUT) fs.writeFileSync(process.env.EVAL_OUT, lines.join("\n") + "\n");
    expect(passed, lines.join("\n")).toBeGreaterThanOrEqual(PASS_MARK);
  }, 300_000);
});
