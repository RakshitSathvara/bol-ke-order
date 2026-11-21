/** Size and type checks for an uploaded utterance. Pure, so it is unit-tested. */

export const MAX_AUDIO_BYTES = 1024 * 1024; // 1 MB; a 25 s Opus clip is ~100 KB
export const MAX_DURATION_MS = 25_000;

// Container type -> file extension. Codec parameters ("; codecs=opus") are ignored.
const AUDIO_TYPES: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
};

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type UploadError =
  | "missing_audio"
  | "empty_audio"
  | "audio_too_large"
  | "unsupported_audio_type"
  | "invalid_order_id";

export type ValidUpload = {
  audio: Blob;
  orderId: string;
  /** Bare container type, e.g. "audio/webm". */
  mimeType: string;
  extension: string;
  /** Client-reported length, clamped; null if absent or nonsense. */
  durationMs: number | null;
};

export function validateUpload(
  form: FormData,
): { ok: true; upload: ValidUpload } | { ok: false; error: UploadError } {
  const orderId = form.get("order_id");
  if (typeof orderId !== "string" || !UUID.test(orderId)) {
    return { ok: false, error: "invalid_order_id" };
  }

  const audio = form.get("audio");
  if (!(audio instanceof Blob)) return { ok: false, error: "missing_audio" };
  if (audio.size === 0) return { ok: false, error: "empty_audio" };
  if (audio.size > MAX_AUDIO_BYTES) return { ok: false, error: "audio_too_large" };

  const mimeType = audio.type.split(";")[0].trim().toLowerCase();
  const extension = AUDIO_TYPES[mimeType];
  if (!extension) return { ok: false, error: "unsupported_audio_type" };

  const rawDuration = Number(form.get("duration_ms"));
  const durationMs =
    Number.isFinite(rawDuration) && rawDuration > 0
      ? Math.min(Math.round(rawDuration), MAX_DURATION_MS)
      : null;

  return {
    ok: true,
    upload: { audio, orderId: orderId.toLowerCase(), mimeType, extension, durationMs },
  };
}
