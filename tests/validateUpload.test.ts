import { describe, expect, it } from "vitest";
import { MAX_AUDIO_BYTES, validateUpload } from "@/lib/stt/validateUpload";

const ORDER_ID = "00000000-0000-4000-8000-000000000003";

function form(fields: { audio?: Blob | string; order_id?: string; duration_ms?: string }) {
  const data = new FormData();
  if (fields.audio !== undefined) data.set("audio", fields.audio);
  if (fields.order_id !== undefined) data.set("order_id", fields.order_id);
  if (fields.duration_ms !== undefined) data.set("duration_ms", fields.duration_ms);
  return data;
}

const clip = (type = "audio/webm;codecs=opus", bytes = 2048) =>
  new Blob([new Uint8Array(bytes)], { type });

describe("validateUpload", () => {
  it("accepts a WebM/Opus clip and strips the codec parameter", () => {
    const result = validateUpload(
      form({ audio: clip(), order_id: ORDER_ID, duration_ms: "3400" }),
    );
    expect(result).toMatchObject({
      ok: true,
      upload: { orderId: ORDER_ID, mimeType: "audio/webm", extension: "webm", durationMs: 3400 },
    });
  });

  it("clamps the reported duration and ignores nonsense", () => {
    const long = validateUpload(form({ audio: clip(), order_id: ORDER_ID, duration_ms: "999999" }));
    expect(long.ok && long.upload.durationMs).toBe(25_000);
    const junk = validateUpload(form({ audio: clip(), order_id: ORDER_ID, duration_ms: "abc" }));
    expect(junk.ok && junk.upload.durationMs).toBeNull();
  });

  it("rejects a missing, empty or oversized clip", () => {
    expect(validateUpload(form({ order_id: ORDER_ID }))).toEqual({ ok: false, error: "missing_audio" });
    expect(validateUpload(form({ audio: "text", order_id: ORDER_ID }))).toEqual({ ok: false, error: "missing_audio" });
    expect(validateUpload(form({ audio: clip("audio/webm", 0), order_id: ORDER_ID }))).toEqual({ ok: false, error: "empty_audio" });
    expect(
      validateUpload(form({ audio: clip("audio/webm", MAX_AUDIO_BYTES + 1), order_id: ORDER_ID })),
    ).toEqual({ ok: false, error: "audio_too_large" });
  });

  it("rejects anything that is not audio", () => {
    for (const type of ["video/webm", "application/pdf", "text/html", ""]) {
      expect(validateUpload(form({ audio: clip(type), order_id: ORDER_ID }))).toEqual({
        ok: false,
        error: "unsupported_audio_type",
      });
    }
  });

  it("rejects a missing or malformed order id", () => {
    expect(validateUpload(form({ audio: clip() }))).toEqual({ ok: false, error: "invalid_order_id" });
    expect(validateUpload(form({ audio: clip(), order_id: "../etc/passwd" }))).toEqual({
      ok: false,
      error: "invalid_order_id",
    });
  });
});
