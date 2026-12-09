/**
 * Text-to-speech adapter. Hides Sarvam Bulbul behind one function.
 *
 * Request shape checked against Sarvam's API reference on 21 Nov 2026:
 * POST https://api.sarvam.ai/text-to-speech, JSON body, header
 * "api-subscription-key"; the response is JSON whose `audios` are base64.
 */

export type SpeakInput = {
  /** Hindi in Devanagari, brand names in Latin script. Romanised Hindi sounds worse. */
  text: string;
  /** The language it is written in; Hindi when left out. */
  language?: "hi-IN" | "gu-IN" | "en-IN";
};

export type SpeakResult = {
  audio: Uint8Array<ArrayBuffer>;
  mimeType: string;
};

export type SpeakErrorCode =
  | "credit" // 402
  | "key" // 401 / 403
  | "text" // 400 / 422: text or voice rejected
  | "rate_limit" // 429
  | "timeout"
  | "vendor";

export class SpeakError extends Error {
  constructor(
    readonly code: SpeakErrorCode,
    readonly status?: number,
    /** Vendor's error message, for server logs only. */
    readonly detail?: string,
  ) {
    super(`speak failed: ${code}${status ? ` (${status})` : ""}`);
    this.name = "SpeakError";
  }
}

export interface Speaker {
  speak(input: SpeakInput): Promise<SpeakResult>;
}

const SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech";

function codeForStatus(status: number): SpeakErrorCode {
  if (status === 402) return "credit";
  if (status === 401 || status === 403) return "key";
  if (status === 400 || status === 422) return "text";
  if (status === 429) return "rate_limit";
  return "vendor";
}

export function sarvamSpeaker(options: {
  apiKey: string;
  model: string;
  speaker: string;
  /** 0.01 to 1; higher is livelier. Sarvam's default when left out: 0.6. */
  temperature?: number;
  /** Hz; Sarvam's default when left out: 22050. */
  sampleRate?: number;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Speaker {
  const { apiKey, model, speaker, temperature, sampleRate = 22050, fetchImpl = fetch, timeoutMs = 15_000 } = options;

  return {
    async speak({ text, language = "hi-IN" }) {
      let response: Response;
      try {
        response = await fetchImpl(SARVAM_TTS_URL, {
          method: "POST",
          headers: {
            "api-subscription-key": apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            text,
            language_code: language,
            model,
            speaker,
            output_audio_codec: "mp3",
            speech_sample_rate: sampleRate,
            ...(temperature === undefined ? {} : { temperature }),
            // Reads digits and English words naturally inside Hindi sentences.
            enable_preprocessing: true,
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        const name = error instanceof Error ? error.name : "";
        throw new SpeakError(
          name === "TimeoutError" || name === "AbortError" ? "timeout" : "vendor",
        );
      }

      if (!response.ok) {
        const detail = await response
          .json()
          .then((json: { error?: { message?: unknown } }) =>
            typeof json?.error?.message === "string"
              ? json.error.message.slice(0, 300)
              : undefined,
          )
          .catch(() => undefined);
        throw new SpeakError(codeForStatus(response.status), response.status, detail);
      }

      let body: unknown;
      try {
        body = await response.json();
      } catch {
        throw new SpeakError("vendor", response.status);
      }
      const first = (body as { audios?: unknown })?.audios;
      const encoded = Array.isArray(first) ? first[0] : undefined;
      if (typeof encoded !== "string" || encoded === "") {
        throw new SpeakError("vendor", response.status);
      }
      return {
        audio: Uint8Array.from(Buffer.from(encoded, "base64")),
        mimeType: "audio/mpeg",
      };
    },
  };
}

/** Returns empty audio; callers always show the text alongside. */
export function mockSpeaker(): Speaker {
  return {
    async speak() {
      return { audio: new Uint8Array(), mimeType: "audio/mpeg" };
    },
  };
}
