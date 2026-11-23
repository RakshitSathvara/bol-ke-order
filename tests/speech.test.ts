import { describe, expect, it, vi } from "vitest";
import type { OrderView, SavedLine } from "@/domain/schema";
import {
  TTS_MODEL,
  TTS_SPEAKER,
  isConfirmPhrase,
  isDonePhrase,
  isReadAllPhrase,
  isSendPhrase,
} from "@/domain/speech";
import { SpeakError, sarvamSpeaker } from "@/lib/adapters/speak";
import { linesSpeech, removalSpeech, spokenName, summariseOrder } from "@/lib/orders/summary";

describe("isDonePhrase", () => {
  it.each(["बस", "बस।", "हो गया", "बस इतना ही", "हाँ बस", "और कुछ नहीं", "Bas", "ho gaya", "That's all."])(
    "%s means the order is finished",
    (said) => {
      expect(isDonePhrase(said)).toBe(true);
    },
  );

  it.each([
    "Maggi 2 carton",
    "बस्ता 2 piece",
    "Surf Excel 1 kg 12 piece और बस इतना ही चाहिए आज के लिए",
    "Matic",
    "26",
    "",
  ])("%s is not a finish phrase", (said) => {
    expect(isDonePhrase(said)).toBe(false);
  });
});

describe("isConfirmPhrase", () => {
  it.each(["हाँ", "हाँ।", "जी हाँ", "ठीक है", "कर दो", "Confirm कर दो", "भेज दो", "haan", "Yes", "हाँ कर दो"])(
    "%s confirms",
    (said) => {
      expect(isConfirmPhrase(said)).toBe(true);
    },
  );

  it.each(["नहीं", "हाँ नहीं रुको", "मत भेजो", "Maggi 2 carton", "हाँ और Maggi 2 carton भी जोड़ दो", "बस", ""])(
    "%s does not",
    (said) => {
      expect(isConfirmPhrase(said)).toBe(false);
    },
  );
});

const line = (overrides: Partial<SavedLine> = {}): SavedLine => ({
  raw_phrase: "Parle-G छोटा 2 carton",
  brand: "Parle",
  item: "Parle-G",
  variant: null,
  pack_size: "small",
  quantity: 2,
  unit: "carton",
  catalogue_item_id: "sku",
  confidence: 0.9,
  clarification: null,
  resolved_by: "auto",
  delta_vs_last: "same",
  label: "Parle-G 65 g",
  line_total: 1440,
  ...overrides,
});
const order = (lines: SavedLine[], estimated_total: number | null): Pick<OrderView, "lines" | "estimated_total"> => ({ lines, estimated_total });

describe("isSendPhrase", () => {
  it("hears the bare command to send the order", () => {
    for (const said of [
      "Send.",
      "send it",
      "Send the order",
      "भेज दो",
      "order भेज दो।",
      "हाँ, भेज दो",
      "ठीक है, अब भेज दो",
      "बस भेज दो",
      "send कर दो",
      "भेज दीजिये",
      "bhej do",
    ]) {
      expect(isSendPhrase(said), said).toBe(true);
    }
  });

  it("is not set off by an order line that asks for goods to be sent", () => {
    for (const said of [
      "Maggi 2 carton भेज दो",
      "Parle-G भेज दो",
      "2 carton भेज देना",
      "Surf Excel भेजो",
      "send 5 carton Maggi",
    ]) {
      expect(isSendPhrase(said), said).toBe(false);
    }
  });

  it("is not set off by a refusal, a bare yes or silence", () => {
    for (const said of ["मत भेजो", "अभी नहीं भेजो", "don't send, wait", "हाँ", "", "बस"]) {
      expect(isSendPhrase(said), said).toBe(false);
    }
  });
});

describe("isReadAllPhrase", () => {
  it("hears a request to read every line", () => {
    for (const said of [
      "पूरा सुनाओ",
      "पूरा order सुनाओ।",
      "सब सुना दो",
      "पूरी list सुनाइये",
      "order पढ़ो",
      "बस, पूरा सुनाओ",
      "pura order sunao",
      "read the whole order",
    ]) {
      expect(isReadAllPhrase(said), said).toBe(true);
    }
  });

  it("is not set off by an order line, a bare word or a long sentence", () => {
    for (const said of [
      "",
      "सुनाओ",
      "बस",
      "पूरा carton 2",
      "Surf Excel 1 kg 12 piece",
      "सब ठीक है",
      "Maggi हटा दो",
      "पूरा order सुनाओ और फिर Maggi 5 carton भी जोड़ दो",
    ]) {
      expect(isReadAllPhrase(said), said).toBe(false);
    }
  });

  it("never doubles as a yes or as a simple done", () => {
    expect(isConfirmPhrase("पूरा सुनाओ")).toBe(false);
    expect(isDonePhrase("पूरा सुनाओ")).toBe(false);
  });
});

describe("reading every line aloud", () => {
  const named = (overrides: Partial<SavedLine> = {}) =>
    line({ label: "Parle-G 65 g", quantity: 2, unit: "carton", ...overrides });

  it("names a line by its catalogue name, or by what was said when unmatched", () => {
    expect(spokenName(named())).toBe("Parle-G 65 g");
    expect(spokenName(named({ label: null, item: "Tiger Biscuit", variant: null, pack_size: "small" }))).toBe(
      "Tiger Biscuit small",
    );
  });

  it("says each line with its quantity and unit, and admits a missing count", () => {
    expect(
      linesSpeech([
        named(),
        named({ label: "Sugar", quantity: 2.5, unit: "kg" }),
        named({ label: "Amul Butter 100 g", quantity: null, unit: "piece" }),
      ]),
    ).toEqual(["Parle-G 65 g, 2 carton। Sugar, 2.5 kg। Amul Butter 100 g, गिनती बाकी है।"]);
  });

  it("cuts a long order into pieces between lines, never inside one", () => {
    const lines = Array.from({ length: 12 }, (_, index) => named({ label: `Item number ${index + 1}` }));
    const parts = linesSpeech(lines, 80);
    expect(parts.length).toBeGreaterThan(1);
    for (const part of parts) {
      expect(part.length).toBeLessThanOrEqual(80);
      expect(part.endsWith("।")).toBe(true);
    }
    expect(parts.join(" ")).toBe(linesSpeech(lines, 10_000)[0]);
  });

  it("has nothing to say for an empty order", () => {
    expect(linesSpeech([])).toEqual([]);
  });

  it("confirms a removal by name, or by count when there are several", () => {
    expect(removalSpeech(["Maggi Noodles 70 g"])).toBe("Maggi Noodles 70 g हटा दिया।");
    expect(removalSpeech(["a", "b", "c"])).toBe("3 items हटा दीं।");
    expect(removalSpeech([])).toBe("");
  });
});

describe("summariseOrder", () => {
  it("states the count, the new items and the total from the saved rows", () => {
    const lines = [...Array.from({ length: 9 }, () => line()), ...Array.from({ length: 3 }, () => line({ delta_vs_last: "new" }))];
    expect(summariseOrder(order(lines, 18400.4))).toEqual({
      ok: true,
      summary_hi: "12 items, 3 नए, कुल लगभग ₹18,400. भेज दूं?",
      speech_text: "12 items, 3 नए, कुल लगभग 18400 रुपये। भेज दूं?",
    });
  });

  it("leaves out the new count when nothing or everything is new", () => {
    const none = summariseOrder(order([line(), line()], 2880));
    expect(none.ok && none.summary_hi).toBe("2 items, कुल लगभग ₹2,880. भेज दूं?");
    const all = summariseOrder(order([line({ delta_vs_last: "new" })], 1440));
    expect(all.ok && all.summary_hi).toBe("1 item, कुल लगभग ₹1,440. भेज दूं?");
  });

  it("always ends by asking to send", () => {
    const result = summariseOrder(order([line()], 1440));
    expect(result.ok && result.summary_hi.endsWith("भेज दूं?")).toBe(true);
    expect(result.ok && result.summary_hi.length).toBeLessThan(160);
  });

  it("refuses an empty order or one with a question still open", () => {
    expect(summariseOrder(order([], 0))).toEqual({ ok: false, reason: "empty" });
    const open = line({ quantity: null, clarification: { question_hi: "कितने?", options: [] } });
    expect(summariseOrder(order([line(), open], 1440))).toEqual({ ok: false, reason: "open_questions" });
  });
});

describe("sarvamSpeaker", () => {
  const speaker = (fetchImpl: typeof fetch, timeoutMs?: number) =>
    sarvamSpeaker({ apiKey: "test-key", model: TTS_MODEL, speaker: TTS_SPEAKER, fetchImpl, timeoutMs });
  const respondWith = (status: number, body: unknown = {}) =>
    vi.fn<typeof fetch>(async () => Response.json(body, { status }));

  it("sends the documented request and decodes the audio", async () => {
    const fetchImpl = respondWith(200, { request_id: "r1", audios: [Buffer.from([1, 2, 3]).toString("base64")] });
    const result = await speaker(fetchImpl).speak({ text: "Amul butter कितने piece?" });
    expect([...result.audio]).toEqual([1, 2, 3]);
    expect(result.mimeType).toBe("audio/mpeg");

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.sarvam.ai/text-to-speech");
    expect(new Headers(init?.headers).get("api-subscription-key")).toBe("test-key");
    expect(JSON.parse(init?.body as string)).toEqual({
      text: "Amul butter कितने piece?",
      language_code: "hi-IN",
      model: "bulbul:v4-flash",
      speaker: TTS_SPEAKER,
      output_audio_codec: "mp3",
      speech_sample_rate: 22050,
      enable_preprocessing: true,
    });
  });

  it.each([
    [402, "credit"],
    [403, "key"],
    [400, "text"],
    [422, "text"],
    [429, "rate_limit"],
    [500, "vendor"],
  ] as const)("maps HTTP %i to %s", async (status, code) => {
    const error = await speaker(respondWith(status, { error: { message: "why" } }))
      .speak({ text: "x" })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SpeakError);
    expect(error).toMatchObject({ code, status, detail: "why" });
  });

  it("treats a response with no audio as a vendor error", async () => {
    await expect(speaker(respondWith(200, { audios: [] })).speak({ text: "x" })).rejects.toMatchObject({ code: "vendor" });
  });

  it("reports a timeout", async () => {
    const hang = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );
    await expect(speaker(hang, 10).speak({ text: "x" })).rejects.toMatchObject({ code: "timeout" });
  });
});
