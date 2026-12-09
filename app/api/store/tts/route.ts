import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import {
  MAX_SPEECH_CHARS,
  TTS_MODEL,
  TTS_SAMPLE_RATE,
  TTS_SPEAKER,
  TTS_SPEAKER_GU,
  TTS_TEMPERATURE,
  spokenUnits,
} from "@/domain/speech";
import { SpeakError, sarvamSpeaker, type SpeakErrorCode } from "@/lib/adapters/speak";
import { storeScope, unauthorized } from "@/lib/auth/guard";
import { AUDIO_BUCKET, db } from "@/lib/db";
import { env } from "@/lib/env";
import { isSpokenLanguage } from "@/lib/stt/language";

export const maxDuration = 30;

const STATUS_FOR: Record<SpeakErrorCode, number> = {
  credit: 503,
  key: 503,
  text: 422,
  rate_limit: 429,
  timeout: 504,
  vendor: 502,
};

/**
 * POST /api/store/tts { text, language? } -> audio/mpeg
 *
 * Speech is cached in Storage under a hash of model, voice and text, so a
 * repeated question ("Kuch aur?") is synthesised once. The text is always
 * shown on screen as well, so a failure here never blocks the shopkeeper.
 */
export async function POST(request: Request) {
  if (!(await storeScope())) return unauthorized();

  // No speech key on this server: the text is already on screen, so just say so.
  const apiKey = env().SARVAM_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "speech_not_configured" }, { status: 503 });

  let body: { text?: unknown; language?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  // "70 g" is read "70 G"; the voice gets "70 ग्राम" (domain/speech.ts).
  const language = isSpokenLanguage(body.language) ? body.language : "hi-IN";
  const said = typeof body.text === "string" ? body.text.trim() : "";
  const text = language === "hi-IN" ? spokenUnits(said) : said;
  const speaker = language === "gu-IN" ? TTS_SPEAKER_GU : TTS_SPEAKER;
  if (text === "" || text.length > MAX_SPEECH_CHARS) {
    return NextResponse.json({ error: "invalid_text" }, { status: 400 });
  }

  const hash = createHash("sha256")
    // Every setting that changes the sound is in the key, so a change is never served old audio.
    .update(`${TTS_MODEL}|${speaker}|${TTS_TEMPERATURE}|${TTS_SAMPLE_RATE}|${language === "hi-IN" ? "" : `${language}|`}${text}`)
    .digest("hex");
  const path = `tts/${hash}.mp3`;
  const bucket = db().storage.from(AUDIO_BUCKET);
  const reply = (audio: BodyInit, cache: "hit" | "miss") =>
    new Response(audio, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "private, max-age=86400",
        "X-Speech-Cache": cache,
      },
    });

  const cached = await bucket.download(path);
  if (cached.data) return reply(cached.data, "hit");

  let spoken;
  try {
    spoken = await sarvamSpeaker({
      apiKey,
      model: TTS_MODEL,
      speaker,
      temperature: TTS_TEMPERATURE,
      sampleRate: TTS_SAMPLE_RATE,
    }).speak({ text, language });
  } catch (error) {
    const code = error instanceof SpeakError ? error.code : "vendor";
    const detail = error instanceof SpeakError ? error.detail : undefined;
    console.error("tts: speak failed", code, detail ?? "");
    return NextResponse.json({ error: code }, { status: STATUS_FOR[code] });
  }

  const stored = await bucket.upload(path, spoken.audio, {
    contentType: spoken.mimeType,
    upsert: true,
  });
  // A failed cache write only costs a repeat synthesis next time.
  if (stored.error) console.error("tts: cache write failed");

  return reply(spoken.audio, "miss");
}
