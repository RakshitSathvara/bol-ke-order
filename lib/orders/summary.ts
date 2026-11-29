import type { OrderView, SavedLine } from "@/domain/schema";
import { MAX_SPEECH_CHARS } from "@/domain/speech";

/**
 * The readback after "बस", built in code from saved rows so the counts and
 * the total can never be misstated. Shape from Activity 2:
 * "Sharma Traders को 8 items, Gupta Agency को 4 items, कुल लगभग ₹18,400. भेज दूं?"
 * Then "हाँ" or "भेज दो" sends. A send command said at any other time sends
 * at once, and sentSpeech says what went to whom.
 *
 * The spoken versions come in short sentences, the way a person says them:
 * Sarvam's guidance is that how text is written matters more to how natural
 * the voice sounds than any setting.
 */
const ASK = "भेज दूं?";

export type OrderSummary =
  | { ok: true; summary_hi: string; speech_text: string }
  | { ok: false; reason: "empty" | "open_questions" };

const items = (count: number) => `${count} ${count === 1 ? "item" : "items"}`;
/** Said aloud, "3 item": the way it is said in Hindi, whatever the count. */
const spokenItems = (count: number) => `${count} item`;

/** "A, B और C". */
const spokenList = (parts: string[]) =>
  parts.length > 1 ? `${parts.slice(0, -1).join(", ")} और ${parts[parts.length - 1]}` : (parts[0] ?? "");

/**
 * What was just sent, said aloud so he hears it went through:
 * "ठीक है। Sharma Traders को 3 item, लगभग 4140 रुपये का। Gupta Agency को 3
 * item, लगभग 4168 रुपये का। दोनों order भेज दिए।"
 */
export function sentSpeech(orders: { name: string; items: number; total: number | null }[]): string {
  const each = orders.map((order) => {
    const total = Math.round(order.total ?? 0);
    return total > 0
      ? `${order.name} को ${spokenItems(order.items)}, लगभग ${total} रुपये का।`
      : `${order.name} को ${spokenItems(order.items)}।`;
  });
  const done = orders.length === 1 ? "Order भेज दिया।" : orders.length === 2 ? "दोनों order भेज दिए।" : "सब order भेज दिए।";
  return ["ठीक है।", ...each, done].join(" ");
}

export function summariseOrder(
  order: Pick<OrderView, "lines" | "estimated_total" | "distributors">,
): OrderSummary {
  if (order.lines.length === 0) return { ok: false, reason: "empty" };
  // A line still waiting on a distributor is an open question too.
  if (order.lines.some((line) => line.clarification || !line.distributor_id)) {
    return { ok: false, reason: "open_questions" };
  }

  const total = Math.round(order.estimated_total ?? 0);
  const parts = order.distributors
    .map((distributor) => ({
      name: distributor.name,
      count: order.lines.filter((line) => line.distributor_id === distributor.id).length,
    }))
    .filter((part) => part.count > 0);
  const who = parts.length > 0
    ? parts.map((part) => `${part.name} को ${items(part.count)}`).join(", ")
    : items(order.lines.length);

  const spokenWho = parts.length > 0
    ? spokenList(parts.map((part) => `${part.name} को ${spokenItems(part.count)}`))
    : spokenItems(order.lines.length);

  return {
    ok: true,
    // On screen: rupee sign and Indian digit grouping.
    summary_hi: `${who}, कुल लगभग ₹${total.toLocaleString("en-IN")}. ${ASK}`,
    // Spoken: short sentences, plain digits and the word, which the voice reads cleanly.
    speech_text: `ठीक है। ${spokenWho}। कुल लगभग ${total} रुपये का order है। ${ASK}`,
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
