import type { OrderView } from "@/domain/schema";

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
