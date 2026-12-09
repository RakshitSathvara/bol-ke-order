import type { RoutedOrder } from "@/domain/schema";

/** Asks /api/store/parse to turn a saved utterance into order lines. */

/**
 * Why words did not become order lines. "not_configured", "key_rejected" and
 * "no_credit": the Claude key is missing, refused, or out of credit.
 * "offline": the server could not be reached at all.
 */
export type ParseFailure = "unauthorized" | "not_configured" | "key_rejected" | "no_credit" | "offline" | "failed";

export type ParseResult = { ok: true; data: RoutedOrder } | { ok: false; reason: ParseFailure };

export async function parseUtterance(
  orderId: string,
  utteranceId: string,
  fetchImpl: typeof fetch = fetch,
  /** Only these words of it, when he said more than the order. */
  part?: string,
): Promise<ParseResult> {
  let response: Response;
  try {
    response = await fetchImpl("/api/store/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order_id: orderId, utterance_id: utteranceId, ...(part ? { part } : {}) }),
    });
  } catch {
    // Network error: the transcript stays on screen as a plain line.
    return { ok: false, reason: "offline" };
  }
  try {
    if (response.ok) {
      return { ok: true, data: (await response.json()) as RoutedOrder };
    }
    if (response.status === 401) return { ok: false, reason: "unauthorized" };
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    if (body.error === "parser_not_configured") return { ok: false, reason: "not_configured" };
    if (body.error === "key") return { ok: false, reason: "key_rejected" };
    if (body.error === "credit") return { ok: false, reason: "no_credit" };
  } catch {
    // An answer that could not be read: the same as a failure.
  }
  // The server already retried the model once; the transcript is the fallback.
  return { ok: false, reason: "failed" };
}
