import { NextResponse } from "next/server";
import {
  TranscribeError,
  sarvamTranscriber,
  type TranscribeErrorCode,
  type TranscribeResult,
} from "@/lib/adapters/transcribe";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { AUDIO_BUCKET, db } from "@/lib/db";
import { env } from "@/lib/env";
import { hearingHintsFor, languagesFor } from "@/lib/stt/hints";
import { languageToRetry, type SpokenLanguage } from "@/lib/stt/language";
import { validateUpload } from "@/lib/stt/validateUpload";

// A hung vendor call fails fast, far below Vercel's ceiling. A doubtful clip is
// heard twice, each call within the adapter's own 20-second limit.
export const maxDuration = 45;

const STATUS_FOR: Record<TranscribeErrorCode, number> = {
  credit: 503,
  key: 503,
  audio: 422,
  rate_limit: 429,
  timeout: 504,
  vendor: 502,
};

/**
 * POST /api/store/stt
 * multipart: audio (WebM/Opus, at most 25 s and 1 MB), order_id, optional duration_ms
 * -> { transcript, language_code, language_probability, heard_as, utterance_id }
 *
 * The clip is heard with no language first. When speech-to-text's guess is not
 * one of the shop's languages, or not sure enough, it is heard again in the
 * last language that passed (lib/stt/language.ts). language_code is the
 * language of the transcript kept; heard_as and language_probability are the
 * first guess and its confidence.
 *
 * Errors are short codes only. Audio and transcripts are never logged.
 */
export async function POST(request: Request) {
  const scope = await storeScope();
  if (!scope) return unauthorized();

  // No speech key on this server (the Docker setup runs without one).
  const apiKey = env().SARVAM_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "speech_not_configured" }, { status: 503 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "invalid_form" }, { status: 400 });
  }

  const checked = validateUpload(form);
  if (!checked.ok) {
    const status = checked.error === "audio_too_large" ? 413 : 400;
    return NextResponse.json({ error: checked.error }, { status });
  }
  const { audio, orderId, mimeType, extension, durationMs } = checked.upload;

  // Check the order before spending vendor credit on it. What speech-to-text is
  // told about this shop (the names to listen for, its languages) loads
  // alongside, so it adds no wait.
  const [order, hints, languages] = await Promise.all([
    db().from("orders").select("id").eq("id", orderId).eq("shop_id", scope.shopId).maybeSingle(),
    hearingHintsFor(scope),
    languagesFor(scope.shopId),
  ]);
  if (order.error) {
    console.error("stt: order lookup failed", order.error.code);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
  if (!order.data) {
    return NextResponse.json({ error: "order_not_found" }, { status: 404 });
  }

  const utteranceId = crypto.randomUUID();
  const audioPath = `${orderId}/${utteranceId}.${extension}`;

  // Keep the clip and transcribe it at the same time.
  const uploadPromise = db()
    .storage.from(AUDIO_BUCKET)
    .upload(audioPath, audio, { contentType: mimeType });

  const transcriber = sarvamTranscriber({ apiKey });
  const hear = (languageCode: SpokenLanguage | null) =>
    transcriber.transcribe({
      audio,
      filename: `utterance.${extension}`,
      keyterms: hints.keyterms,
      languageCode,
    });
  const startedAt = performance.now();
  let guess: TranscribeResult;
  try {
    guess = await hear(null);
  } catch (error) {
    const code = error instanceof TranscribeError ? error.code : "vendor";
    const vendorStatus = error instanceof TranscribeError ? error.status : undefined;
    const detail = error instanceof TranscribeError ? error.detail : undefined;
    console.error("stt: transcribe failed", code, vendorStatus ?? "", detail ?? "");
    // The clip is useless without a transcript row pointing at it.
    void uploadPromise.then(({ error: uploadError }) => {
      if (!uploadError) void db().storage.from(AUDIO_BUCKET).remove([audioPath]);
    });
    return NextResponse.json({ error: code }, { status: STATUS_FOR[code] });
  }

  // Nothing was heard: a second call would hear nothing too.
  const retryIn = guess.transcript.trim() ? languageToRetry(guess, languages) : null;
  let kept = guess;
  if (retryIn) {
    try {
      kept = await hear(retryIn);
    } catch (error) {
      // The first transcript is still better than none.
      const code = error instanceof TranscribeError ? error.code : "vendor";
      console.error("stt: second hearing failed", code);
    }
  }
  const sttMs = Math.round(performance.now() - startedAt);
  const languageCode = kept === guess ? guess.languageCode : retryIn;

  const upload = await uploadPromise;
  if (upload.error) {
    // Losing the clip must not lose the utterance.
    console.error("stt: audio upload failed");
  }

  const transcript = kept.transcript.trim();

  const inserted = await db()
    .from("utterances")
    .insert({
      id: utteranceId,
      order_id: orderId,
      audio_url: upload.error ? null : audioPath,
      transcript,
      language_code: languageCode,
      language_probability: guess.languageProbability,
      heard_as: guess.languageCode,
      duration_ms: durationMs,
      stt_ms: sttMs,
      sarvam_request_id: kept.requestId,
    });
  if (inserted.error) {
    console.error("stt: utterance insert failed", inserted.error.code);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }

  if (!transcript) {
    // Logged with its timing, but there is nothing to show.
    return NextResponse.json({ error: "no_speech" }, { status: 422 });
  }

  return NextResponse.json({
    transcript,
    language_code: languageCode,
    language_probability: guess.languageProbability,
    heard_as: guess.languageCode,
    utterance_id: utteranceId,
  });
}
