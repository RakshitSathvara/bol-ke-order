/** Uploads one utterance to /api/store/stt, retrying once before giving up. */

export type SttResponse = {
  transcript: string;
  language_code: string | null;
  language_probability: number | null;
  utterance_id: string;
};

export type SendResult =
  | { ok: true; data: SttResponse }
  | { ok: false; reason: "unauthorized" | "not_configured" | "failed" };

/** Server and network trouble is worth one more try; a rejected clip is not. */
function retryable(status: number): boolean {
  return status >= 500 || status === 429;
}

export async function sendUtterance(
  audio: Blob,
  orderId: string,
  durationMs: number,
  fetchImpl: typeof fetch = fetch,
): Promise<SendResult> {
  for (let attempt = 0; attempt < 2; attempt++) {
    // A FormData body cannot be reused, so build it per attempt.
    const form = new FormData();
    form.set("audio", audio, "utterance");
    form.set("order_id", orderId);
    form.set("duration_ms", String(durationMs));

    try {
      const response = await fetchImpl("/api/store/stt", { method: "POST", body: form });
      if (response.ok) {
        return { ok: true, data: (await response.json()) as SttResponse };
      }
      if (response.status === 401) return { ok: false, reason: "unauthorized" };
      if (response.status === 503) {
        // No speech key on this server: trying again will not help.
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        if (body.error === "speech_not_configured") return { ok: false, reason: "not_configured" };
      }
      if (!retryable(response.status)) return { ok: false, reason: "failed" };
    } catch {
      // Network error: fall through to the retry.
    }
  }
  return { ok: false, reason: "failed" };
}
