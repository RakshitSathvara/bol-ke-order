import type { OrderView, SavedLine } from "@/domain/schema";
import { MAX_SPEECH_CHARS } from "@/domain/speech";

/**
 * The readback sentence, built in code from saved rows so the counts and the
 * total can never be misstated. Shape from the Build Spec:
 * "12 items, 3 नए, कुल लगभग ₹18,400. भेज दूं?"
 *
 * A yes after it sends the order to the distributor's inbox.
 */
const ASK = "भेज दूं?";

export type OrderSummary =
  | { ok: true; summary_hi: string; speech_text: string }
  | { ok: false; reason: "empty" | "open_questions" };

export function summariseOrder(order: Pick<OrderView, "lines" | "estimated_total">): OrderSummary {
  if (order.lines.length === 0) return { ok: false, reason: "empty" };
  if (order.lines.some((line) => line.clarification)) {
    return { ok: false, reason: "open_questions" };
  }

  const count = order.lines.length;
  const fresh = order.lines.filter((line) => line.delta_vs_last === "new").length;
  const total = Math.round(order.estimated_total ?? 0);

  const items = `${count} ${count === 1 ? "item" : "items"}`;
  // "all new" adds nothing when there is no earlier order to compare with.
  const newPart = fresh > 0 && fresh < count ? `, ${fresh} नए` : "";

  return {
    ok: true,
    // On screen: rupee sign and Indian digit grouping.
    summary_hi: `${items}${newPart}, कुल लगभग ₹${total.toLocaleString("en-IN")}. ${ASK}`,
    // Spoken: plain digits and the word, which the voice reads cleanly.
    speech_text: `${items}${newPart}, कुल लगभग ${total} रुपये। ${ASK}`,
  };
}

type SpokenLine = Pick<SavedLine, "label" | "item" | "variant" | "pack_size" | "quantity" | "unit">;

/** A line's name as it is said aloud: the catalogue name when there is one. */
export function spokenName(line: Omit<SpokenLine, "quantity" | "unit">): string {
  return line.label ?? [line.item, line.variant, line.pack_size].filter(Boolean).join(" ");
}

/**
 * Every line of the order as speech, for "पूरा सुनाओ". Built in code from the
 * saved rows, like the summary, so what is heard is what will be sent. The
 * result is cut into pieces short enough for one speech request each, always
 * between lines and never inside one.
 */
export function linesSpeech(lines: SpokenLine[], maxChars = MAX_SPEECH_CHARS): string[] {
  const sentences = lines.map((line) =>
    line.quantity === null
      ? `${spokenName(line)}, गिनती बाकी है।`
      : `${spokenName(line)}, ${Number(line.quantity)} ${line.unit}।`,
  );
  const parts: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    const next = current === "" ? sentence : `${current} ${sentence}`;
    if (next.length <= maxChars) current = next;
    else {
      if (current !== "") parts.push(current);
      current = sentence.slice(0, maxChars);
    }
  }
  if (current !== "") parts.push(current);
  return parts;
}

/** What the app says after taking lines off: the name for one, a count for more. */
export function removalSpeech(names: string[]): string {
  if (names.length === 0) return "";
  return names.length === 1 ? `${names[0]} हटा दिया।` : `${names.length} items हटा दीं।`;
}
