/**
 * Speech-to-text adapter. Hides Sarvam behind one function so a fallback or a
 * mock is a one-file swap.
 *
 * Request shape checked against Sarvam's REST reference on 14 and 23 Nov 2026:
 * POST https://api.sarvam.ai/speech-to-text, multipart/form-data,
 * header "api-subscription-key", fields model, mode, file, language_code
 * (optional), and keyterms as a JSON-encoded array (saaras:v4 only, at most
 * 50 terms of at most 64 characters each).
 */

export type TranscribeInput = {
  audio: Blob;
  /** File name sent to the vendor; the extension should match the audio type. */
  filename: string;
  /** Up to 50 brand and product names to bias recognition towards. */
  keyterms?: string[];
  /**
   * The language to hear the clip in, e.g. "hi-IN". Without it the vendor
   * guesses per clip and returns its confidence, but a short clip is sometimes
   * written in another language's script; the STT route checks the guess and
   * hears a doubtful clip again with a language (lib/stt/language.ts). A code
   * the vendor does not list is not sent.
   */
  languageCode?: string | null;
};

export type TranscribeResult = {
  transcript: string;
  languageCode: string | null;
  languageProbability: number | null;
  requestId: string | null;
};

export type TranscribeErrorCode =
  | "credit" // 402: prepaid credit has run out
  | "key" // 401 / 403: wrong or rotated key
  | "audio" // 400 / 422: audio rejected (too long, unreadable, wrong format)
  | "rate_limit" // 429
  | "timeout"
  | "vendor"; // anything else, including malformed responses

export class TranscribeError extends Error {
  constructor(
    readonly code: TranscribeErrorCode,
    readonly status?: number,
    /** Vendor's error message, for server logs only. Never sent to the client. */
    readonly detail?: string,
  ) {
    super(`transcribe failed: ${code}${status ? ` (${status})` : ""}`);
    this.name = "TranscribeError";
  }
}

export interface Transcriber {
  transcribe(input: TranscribeInput): Promise<TranscribeResult>;
}

const SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text";
const MAX_KEYTERMS = 50;
const MAX_KEYTERM_LENGTH = 64;
/** The language codes the reference lists. "unknown" (guess) is the same as sending none. */
const LANGUAGES = new Set([
  "hi-IN", "bn-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN", "en-IN", "gu-IN", "as-IN",
  "ur-IN", "ne-IN", "kok-IN", "ks-IN", "sd-IN", "sa-IN", "sat-IN", "mni-IN", "brx-IN", "mai-IN", "doi-IN",
]);

function codeForStatus(status: number): TranscribeErrorCode {
  if (status === 402) return "credit";
  if (status === 401 || status === 403) return "key";
  if (status === 400 || status === 422) return "audio";
  if (status === 429) return "rate_limit";
  return "vendor";
}

export function sarvamTranscriber(options: {
  apiKey: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Transcriber {
  const { apiKey, fetchImpl = fetch, timeoutMs = 20_000 } = options;

  return {
    async transcribe({ audio, filename, keyterms, languageCode }) {
      const form = new FormData();
      form.set("model", "saaras:v4");
      // codemix keeps brand names in Latin script and Hindi in Devanagari.
      form.set("mode", "codemix");
      // With a language the transcript is written in that language's script.
      // Without one the model guesses, and returns language_probability.
      if (languageCode && LANGUAGES.has(languageCode)) form.set("language_code", languageCode);
      const terms = (keyterms ?? [])
        .filter((term) => term.length > 0 && term.length <= MAX_KEYTERM_LENGTH)
        .slice(0, MAX_KEYTERMS);
      if (terms.length > 0) form.set("keyterms", JSON.stringify(terms));
      // Sarvam matches the part's content type exactly: "audio/webm" is accepted
      // but the browser's "audio/webm;codecs=opus" is rejected with a 400.
      const bareType = audio.type.split(";")[0].trim().toLowerCase();
      form.set("file", new Blob([audio], { type: bareType }), filename);

      let response: Response;
      try {
        response = await fetchImpl(SARVAM_STT_URL, {
          method: "POST",
          headers: { "api-subscription-key": apiKey },
          body: form,
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        const name = error instanceof Error ? error.name : "";
        throw new TranscribeError(
          name === "TimeoutError" || name === "AbortError" ? "timeout" : "vendor",
        );
      }

      if (!response.ok) {
        // The vendor's own explanation, e.g. "Invalid file type: ...". It
        // describes the request, never the audio or a transcript.
        const detail = await response
          .json()
          .then((json: { error?: { message?: unknown } }) =>
            typeof json?.error?.message === "string"
              ? json.error.message.slice(0, 300)
              : undefined,
          )
          .catch(() => undefined);
        throw new TranscribeError(
          codeForStatus(response.status),
          response.status,
          detail,
        );
      }

      let body: unknown;
      try {
        body = await response.json();
      } catch {
        throw new TranscribeError("vendor", response.status);
      }
      if (
        typeof body !== "object" ||
        body === null ||
        typeof (body as { transcript?: unknown }).transcript !== "string"
      ) {
        throw new TranscribeError("vendor", response.status);
      }

      const data = body as {
        transcript: string;
        language_code?: unknown;
        language_probability?: unknown;
        request_id?: unknown;
      };
      return {
        transcript: data.transcript,
        languageCode:
          typeof data.language_code === "string" ? data.language_code : null,
        languageProbability:
          typeof data.language_probability === "number"
            ? data.language_probability
            : null,
        requestId: typeof data.request_id === "string" ? data.request_id : null,
      };
    },
  };
}

/** Fixed-answer transcriber for tests and offline work. */
export function mockTranscriber(
  transcript = "Parle-G छोटा दो carton",
): Transcriber {
  return {
    async transcribe() {
      return {
        transcript,
        languageCode: "hi-IN",
        languageProbability: 0.95,
        requestId: "mock",
      };
    },
  };
}
