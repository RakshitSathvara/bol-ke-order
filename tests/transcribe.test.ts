import { describe, expect, it, vi } from "vitest";
import {
  TranscribeError,
  mockTranscriber,
  sarvamTranscriber,
} from "@/lib/adapters/transcribe";
import success from "./fixtures/sarvam-stt-success.json";

const audio = new Blob([new Uint8Array(512)], { type: "audio/webm" });
const input = { audio, filename: "utterance.webm" };

function respondWith(status: number, body: unknown = {}) {
  return vi.fn<typeof fetch>(async () => Response.json(body, { status }));
}

describe("sarvamTranscriber", () => {
  it("sends the documented request and maps the response", async () => {
    const fetchImpl = respondWith(200, success);
    const result = await sarvamTranscriber({ apiKey: "test-key", fetchImpl }).transcribe({
      ...input,
      keyterms: ["Parle-G", "Surf Excel"],
    });

    expect(result).toEqual({
      transcript: "Parle-G छोटा 2 carton, Surf Excel 1 kg 12 piece.",
      languageCode: "hi-IN",
      languageProbability: 0.95,
      requestId: "20261121_00000000-0000-0000-0000-000000000000",
    });

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.sarvam.ai/speech-to-text");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("api-subscription-key")).toBe("test-key");
    const form = init?.body as FormData;
    expect(form.get("model")).toBe("saaras:v4");
    expect(form.get("mode")).toBe("codemix");
    expect(form.has("language_code")).toBe(false);
    expect(form.get("keyterms")).toBe('["Parle-G","Surf Excel"]');
    expect((form.get("file") as File).name).toBe("utterance.webm");
  });

  it("strips codec parameters from the content type, which Sarvam rejects", async () => {
    const fetchImpl = respondWith(200, success);
    const recorded = new Blob([new Uint8Array(512)], { type: "audio/webm;codecs=opus" });
    await sarvamTranscriber({ apiKey: "k", fetchImpl }).transcribe({
      audio: recorded,
      filename: "utterance.webm",
    });
    const file = (fetchImpl.mock.calls[0][1]?.body as FormData).get("file") as File;
    expect(file.type).toBe("audio/webm");
    expect(file.size).toBe(512);
  });

  it("keeps the vendor's error message for the server log", async () => {
    const fetchImpl = respondWith(400, {
      error: { message: "Invalid file type: audio/webm;codecs=opus.", code: "invalid_request_error" },
    });
    const error = await sarvamTranscriber({ apiKey: "k", fetchImpl })
      .transcribe(input)
      .catch((e: unknown) => e);
    expect(error).toMatchObject({ code: "audio", status: 400, detail: "Invalid file type: audio/webm;codecs=opus." });
  });

  it("omits keyterms when there are none and caps them at 50", async () => {
    const none = respondWith(200, success);
    await sarvamTranscriber({ apiKey: "k", fetchImpl: none }).transcribe(input);
    expect((none.mock.calls[0][1]?.body as FormData).has("keyterms")).toBe(false);

    const many = respondWith(200, success);
    await sarvamTranscriber({ apiKey: "k", fetchImpl: many }).transcribe({
      ...input,
      keyterms: Array.from({ length: 80 }, (_, i) => `term${i}`),
    });
    const sent = JSON.parse((many.mock.calls[0][1]?.body as FormData).get("keyterms") as string);
    expect(sent).toHaveLength(50);
  });

  it("drops a hint the vendor would reject for its length", async () => {
    const fetchImpl = respondWith(200, success);
    await sarvamTranscriber({ apiKey: "k", fetchImpl }).transcribe({
      ...input,
      keyterms: ["Parle-G", "x".repeat(65), "", "Surf Excel"],
    });
    const sent = JSON.parse((fetchImpl.mock.calls[0][1]?.body as FormData).get("keyterms") as string);
    expect(sent).toEqual(["Parle-G", "Surf Excel"]);
  });

  it("sends the shop's language when the vendor lists it, and guesses otherwise", async () => {
    const sentWith = async (languageCode: string | null | undefined) => {
      const fetchImpl = respondWith(200, success);
      await sarvamTranscriber({ apiKey: "k", fetchImpl }).transcribe({ ...input, languageCode });
      return (fetchImpl.mock.calls[0][1]?.body as FormData).get("language_code");
    };
    expect(await sentWith("hi-IN")).toBe("hi-IN");
    expect(await sentWith("gu-IN")).toBe("gu-IN");
    // No language, or one the vendor does not know: say nothing and let it guess.
    expect(await sentWith(undefined)).toBeNull();
    expect(await sentWith(null)).toBeNull();
    expect(await sentWith("xx-XX")).toBeNull();
    expect(await sentWith("unknown")).toBeNull();
  });

  it.each([
    [402, "credit"],
    [403, "key"],
    [401, "key"],
    [422, "audio"],
    [400, "audio"],
    [429, "rate_limit"],
    [500, "vendor"],
  ] as const)("maps HTTP %i to %s", async (status, code) => {
    const transcriber = sarvamTranscriber({ apiKey: "k", fetchImpl: respondWith(status) });
    const error = await transcriber.transcribe(input).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TranscribeError);
    expect(error).toMatchObject({ code, status });
  });

  it("reports a timeout", async () => {
    const fetchImpl = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );
    const transcriber = sarvamTranscriber({ apiKey: "k", fetchImpl, timeoutMs: 10 });
    await expect(transcriber.transcribe(input)).rejects.toMatchObject({ code: "timeout" });
  });

  it("treats a network failure or a malformed body as a vendor error", async () => {
    const offline = vi.fn<typeof fetch>(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(
      sarvamTranscriber({ apiKey: "k", fetchImpl: offline }).transcribe(input),
    ).rejects.toMatchObject({ code: "vendor" });

    await expect(
      sarvamTranscriber({ apiKey: "k", fetchImpl: respondWith(200, { nope: true }) }).transcribe(input),
    ).rejects.toMatchObject({ code: "vendor" });
  });

  it("never puts the key in an error", async () => {
    const transcriber = sarvamTranscriber({ apiKey: "super-secret", fetchImpl: respondWith(403) });
    const error = (await transcriber.transcribe(input).catch((e: unknown) => e)) as Error;
    expect(error.message).not.toContain("super-secret");
  });
});

describe("mockTranscriber", () => {
  it("returns its fixed transcript", async () => {
    expect((await mockTranscriber("दो carton").transcribe(input)).transcript).toBe("दो carton");
  });
});
