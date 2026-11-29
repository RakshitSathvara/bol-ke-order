import type { RoutedOrder } from "@/domain/schema";

/** Asks /api/store/parse to turn a saved utterance into order lines. */

export type ParseResult =
  | { ok: true; data: RoutedOrder }
  | { ok: false; reason: "unauthorized" | "not_configured" | "failed" };

export async function parseUtterance(
  orderId: string,
  utteranceId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ParseResult> {
  try {
    const response = await fetchImpl("/api/store/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order_id: orderId, utterance_id: utteranceId }),
    });
    if (response.ok) {
      return { ok: true, data: (await response.json()) as RoutedOrder };
    }
    if (response.status === 401) return { ok: false, reason: "unauthorized" };
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    if (body.error === "parser_not_configured") {
      return { ok: false, reason: "not_configured" };
    }
  } catch {
    // Network error: the transcript stays on screen as a plain line.
  }
  // The server already retried the model once; the transcript is the fallback.
  return { ok: false, reason: "failed" };
}
