/** Uploads one utterance to /api/store/stt, retrying once before giving up. */

export type SttResponse = {
  transcript: string;
  /** The language the transcript is in. */
  language_code: string | null;
  /** How sure speech-to-text was of its own first guess, heard_as. */
  language_probability: number | null;
  /** The first guess; differs from language_code when the clip was heard again. */
  heard_as: string | null;
  utterance_id: string;
};

/**
 * Why a clip was not heard. "not_configured", "key_rejected" and
 * "no_credit": the speech key is missing, refused, or out of credit.
 * "offline": the server could not be reached at all.
 */
export type SendFailure = "unauthorized" | "not_configured" | "key_rejected" | "no_credit" | "offline" | "failed";

export type SendResult = { ok: true; data: SttResponse } | { ok: false; reason: SendFailure };

/** Server and network trouble is worth one more try; a rejected clip is not. */
function retryable(status: number): boolean {
  return status >= 500 || status === 429;
}

/** The speech key is the problem: trying again will not help. */
function keyFailure(error: unknown): "not_configured" | "key_rejected" | "no_credit" | null {
  if (error === "speech_not_configured") return "not_configured";
  if (error === "key") return "key_rejected";
  if (error === "credit") return "no_credit";
  return null;
}

export async function sendUtterance(
  audio: Blob,
  orderId: string,
  durationMs: number,
  fetchImpl: typeof fetch = fetch,
): Promise<SendResult> {
  let unreachable = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    // A FormData body cannot be reused, so build it per attempt.
    const form = new FormData();
    form.set("audio", audio, "utterance");
    form.set("order_id", orderId);
    form.set("duration_ms", String(durationMs));

    let answered = false;
    try {
      const response = await fetchImpl("/api/store/stt", { method: "POST", body: form });
      answered = true;
      if (response.ok) {
        return { ok: true, data: (await response.json()) as SttResponse };
      }
      if (response.status === 401) return { ok: false, reason: "unauthorized" };
      if (response.status === 503) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        const reason = keyFailure(body.error);
        if (reason) return { ok: false, reason };
      }
      if (!retryable(response.status)) return { ok: false, reason: "failed" };
    } catch {
      // Network error: fall through to the retry.
    }
    unreachable = !answered;
  }
  return { ok: false, reason: unreachable ? "offline" : "failed" };
}
