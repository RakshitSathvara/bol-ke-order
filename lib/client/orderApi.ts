import type { DraftLine, OrderView } from "@/domain/schema";

/** Browser calls to the order routes. Each returns null on any failure. */

async function call<T>(
  path: string,
  init: RequestInit | undefined,
  fetchImpl: typeof fetch,
): Promise<T | "unauthorized" | null> {
  try {
    const response = await fetchImpl(path, init);
    if (response.status === 401) return "unauthorized";
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export type ResolveResponse = {
  resolved: boolean;
  alias_added: boolean;
  order: OrderView;
  /** Items the answer took off because no distributor can supply them now. */
  unavailable?: string[];
  /** The item he chose to keep on pending orders. */
  kept_pending?: string;
};

export const fetchOrder = (orderId: string, fetchImpl: typeof fetch = fetch) =>
  call<{ order: OrderView }>(`/api/store/orders/${orderId}`, undefined, fetchImpl);

export const saveOrderLines = (
  orderId: string,
  lines: DraftLine[],
  fetchImpl: typeof fetch = fetch,
) => call<{ order: OrderView }>(`/api/store/orders/${orderId}/lines`, json("PUT", { lines }), fetchImpl);

export const resolveByVoice = (
  orderId: string,
  lineIndex: number,
  utteranceId: string,
  fetchImpl: typeof fetch = fetch,
) =>
  call<ResolveResponse>(
    `/api/store/orders/${orderId}/resolve`,
    json("POST", { line_index: lineIndex, utterance_id: utteranceId, source: "voice" }),
    fetchImpl,
  );

export const resolveByTap = (
  orderId: string,
  lineIndex: number,
  optionIndex: number,
  fetchImpl: typeof fetch = fetch,
) =>
  call<ResolveResponse>(
    `/api/store/orders/${orderId}/resolve`,
    json("POST", { line_index: lineIndex, option_index: optionIndex, source: "tap" }),
    fetchImpl,
  );

export type SummaryResponse =
  | { ok: true; summary_hi: string; speech_text: string }
  | { ok: false; reason: "empty" | "open_questions" | "unauthorized" | "failed" };

export async function fetchSummary(
  orderId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<SummaryResponse> {
  try {
    const response = await fetchImpl(`/api/store/orders/${orderId}/summary`, { method: "POST" });
    if (response.status === 401) return { ok: false, reason: "unauthorized" };
    const body = (await response.json()) as {
      summary_hi?: string;
      speech_text?: string;
      error?: string;
    };
    if (response.ok && body.summary_hi && body.speech_text) {
      return { ok: true, summary_hi: body.summary_hi, speech_text: body.speech_text };
    }
    if (body.error === "empty" || body.error === "open_questions") {
      return { ok: false, reason: body.error };
    }
  } catch {
    // fall through
  }
  return { ok: false, reason: "failed" };
}

export type PriceResponse =
  | { ok: true; answer_hi: string; speech_text: string }
  | { ok: false; reason: "unknown_product" | "unauthorized" | "failed" };

export async function askQuestion(
  orderId: string,
  utteranceId: string,
  fetchImpl: typeof fetch = fetch,
  /** He asked about a rate in words of his own. */
  understood = false,
): Promise<PriceResponse> {
  try {
    const response = await fetchImpl(
      `/api/store/orders/${orderId}/ask`,
      json("POST", understood ? { utterance_id: utteranceId, understood } : { utterance_id: utteranceId }),
    );
    if (response.status === 401) return { ok: false, reason: "unauthorized" };
    const body = (await response.json()) as {
      answer_hi?: string;
      speech_text?: string;
      error?: string;
    };
    if (response.ok && body.answer_hi && body.speech_text) {
      return { ok: true, answer_hi: body.answer_hi, speech_text: body.speech_text };
    }
    if (body.error === "unknown_product") return { ok: false, reason: "unknown_product" };
  } catch {
    // fall through
  }
  return { ok: false, reason: "failed" };
}
