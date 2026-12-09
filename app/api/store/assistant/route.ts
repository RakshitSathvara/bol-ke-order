import { NextResponse } from "next/server";
import { SCREENS, type Screen } from "@/domain/assistant";
import { asciiDigits } from "@/domain/speech";
import { ParseError } from "@/lib/adapters/parseOrder";
import { claudeUnderstander } from "@/lib/adapters/understand";
import { act, carryOut, emptyResult, numberedStock, type Confirm } from "@/lib/assistant/actions";
import { say, type SayLang } from "@/lib/assistant/say";
import { today } from "@/lib/dates";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { bodyOf, isId, storeRoute } from "@/lib/shop/api";
import { FieldError, ShopError } from "@/lib/shop/errors";
import { openBill } from "@/lib/stock/bills";

export const maxDuration = 30;

const texts = (value: unknown, most: number): string[] =>
  Array.isArray(value)
    ? value.filter((one): one is string => typeof one === "string").slice(-most).map((one) => one.slice(0, 300))
    : [];

/** The shape only: each is checked against the shop's own data when it is done. */
const confirmOf = (value: unknown): Confirm[] =>
  Array.isArray(value) ? (value.filter((one) => typeof one === "object" && one !== null) as Confirm[]).slice(0, 8) : [];

/**
 * POST /api/store/assistant
 *   { utterance_id, screen, recent, asked, waiting, confirm }   what he said
 *   { answer: "yes" | "no", confirm, language }                 the Yes or No button
 * -> AssistantResult (lib/assistant/actions.ts)
 *
 * The words come from the saved utterance, so only what was really spoken
 * reaches the model. 503 when there is no key: the screens' buttons still work.
 */
export const POST = storeRoute(async ({ scope, request }) => {
  const body = await bodyOf(request);
  const confirm = confirmOf(body.confirm);

  if (body.answer === "yes" || body.answer === "no") {
    const language: SayLang = body.language === "gu" || body.language === "en" ? body.language : "hi";
    const result = emptyResult(language);
    if (body.answer === "no") result.replies.push(say(language, "okay_no"));
    else if (confirm.length === 0) result.replies.push(say(language, "nothing_to_confirm"));
    else await carryOut(scope, confirm, result);
    return result;
  }

  if (!isId(body.utterance_id)) throw new FieldError("utterance_id");
  const apiKey = env().ANTHROPIC_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "parser_not_configured" }, { status: 503 });

  const utterance = await db()
    .from("utterances")
    .select("transcript, orders!inner(shop_id)")
    .eq("id", body.utterance_id)
    .eq("orders.shop_id", scope.shopId)
    .maybeSingle();
  if (utterance.error) throw new ShopError("server");
  if (!utterance.data) throw new ShopError("not_found");
  const transcript = asciiDigits((utterance.data.transcript ?? "").trim());

  const [stock, bill] = await Promise.all([numberedStock(scope.shopId), openBill(scope.shopId)]);
  const asked = body.asked as { question?: unknown; options?: unknown } | null | undefined;
  const startedAt = performance.now();
  let understood;
  try {
    understood = await claudeUnderstander({ apiKey, workspaceId: env().ANTHROPIC_WORKSPACE_ID }).understand({
      transcript,
      screen: SCREENS.includes(body.screen as Screen) ? (body.screen as Screen) : "other",
      today: today(),
      recent: texts(body.recent, 8),
      asked:
        asked && typeof asked.question === "string"
          ? { question: asked.question.slice(0, 500), options: texts(asked.options, 5) }
          : null,
      waiting_for_yes: typeof body.waiting === "string" ? body.waiting.slice(0, 500) : null,
      bill: bill && bill.lines.map((line) => `${line.label}, ${line.asked} ${line.unit}`),
      agencies: scope.distributors.map((one) => one.name),
      stock: stock.map(({ label, unit }) => ({ label, unit })),
    });
  } catch (error) {
    const code = error instanceof ParseError ? error.code : "vendor";
    console.error("assistant: model call failed", code, error instanceof ParseError ? (error.detail ?? "") : "");
    return NextResponse.json({ error: code }, { status: code === "key" || code === "credit" ? 503 : 502 });
  }
  const timing = await db()
    .from("utterances")
    .update({ parse_ms: Math.round(performance.now() - startedAt) })
    .eq("id", body.utterance_id);
  if (timing.error) console.error("assistant: timing update failed", timing.error.code);

  return act(scope, stock, understood, confirm);
});
