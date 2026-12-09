import { describe, expect, it, vi } from "vitest";
import type { OrderView, SavedLine } from "@/domain/schema";
import {
  TTS_MODEL,
  TTS_SPEAKER,
  asciiDigits,
  distributorNamed,
  isConfirmPhrase,
  isDonePhrase,
  isReadAllPhrase,
  isRemovePhrase,
  isSendPhrase,
  isUndoPhrase,
  moveCommandOf,
  sendTargetOf,
  sentencesOf,
  spokenUnits,
} from "@/domain/speech";
import { SpeakError, sarvamSpeaker } from "@/lib/adapters/speak";
import { linesSpeech, removalSpeech, sentSpeech, spokenName, summariseOrder } from "@/lib/orders/summary";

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
  unit_price: 10,
  units_per: 72,
  price_saved: false,
  accepted_quantity: null,
  received_quantity: null,
  received_reason: null,
  received_note: null,
  shortage_action: null,
  distributor_id: "sharma",
  ...overrides,
});
const SHARMA = { id: "sharma", name: "Sharma Traders" };
const GUPTA = { id: "gupta", name: "Gupta Agency" };
const DISTRIBUTORS = [SHARMA, GUPTA];
const order = (
  lines: SavedLine[],
  estimated_total: number | null,
): Pick<OrderView, "lines" | "estimated_total" | "distributors"> => ({
  lines,
  estimated_total,
  distributors: DISTRIBUTORS,
});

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

  it("hears placing the order said with the word order", () => {
    for (const said of ["Order कर दो।", "Order भरो।", "okay order place karo", "ऑर्डर कर दीजिये"]) {
      expect(isSendPhrase(said), said).toBe(true);
    }
    for (const said of ["कर दो", "order cancel kar do", "Maggi का order कर दो", "Parle-G 3 कर दो", "order मत करो"]) {
      expect(isSendPhrase(said), said).toBe(false);
    }
  });

  it("hears it in Hinglish and Gujarati, with a yes in front, and for both orders", () => {
    for (const said of ["haan bhej do", "ji bhej do", "mokli do", "મોકલી દો", "હા, મોકલી દો", "दोनों को भेज दो", "सब भेज दो"]) {
      expect(isSendPhrase(said), said).toBe(true);
    }
  });

  it("is not set off by a refusal, a bare yes or silence", () => {
    for (const said of ["मत भेजो", "अभी नहीं भेजो", "don't send, wait", "हाँ", "haan", "ji", "ok", "हाँ जी", "", "बस"]) {
      expect(isSendPhrase(said), said).toBe(false);
    }
  });
});

describe("distributorNamed", () => {
  it.each([
    ["Gupta", "gupta"],
    ["गुप्ता", "gupta"],
    ["Sharma Traders", "sharma"],
    ["traders वाले", "sharma"],
    ["Agency से", "gupta"],
  ])("hears %s as one distributor", (said, id) => {
    expect(distributorNamed(said, DISTRIBUTORS)?.id).toBe(id);
  });

  it.each(["Sharma या Gupta", "दोनों", "Maggi", ""])("hears no one distributor in %s", (said) => {
    expect(distributorNamed(said, DISTRIBUTORS)).toBeNull();
  });
});

describe("sendTargetOf", () => {
  it.each([
    ["सिर्फ Sharma को भेज दो", "sharma"],
    ["sirf Sharma ko bhej do", "sharma"],
    ["Gupta Agency को भेज दो", "gupta"],
    ["only Gupta, send it", "gupta"],
    ["केवल गुप्ता को भेज दीजिये", "gupta"],
    ["sirf Sharma ka order kar do", "sharma"],
  ])("%s sends one distributor's order", (said, id) => {
    expect(sendTargetOf(said, DISTRIBUTORS)?.id).toBe(id);
  });

  it.each([
    "भेज दो",
    "Sharma Traders",
    "Sharma को 2 carton Maggi भेज दो",
    "Maggi Gupta से मंगाओ",
    "Sharma को मत भेजो",
    "Sharma और Gupta को भेज दो",
  ])("%s does not", (said) => {
    expect(sendTargetOf(said, DISTRIBUTORS)).toBeNull();
  });
});

describe("moveCommandOf", () => {
  it.each([
    ["Maggi Gupta से मंगाओ", "gupta", ["maggi"]],
    ["Maggi Gupta se mangao", "gupta", ["maggi"]],
    ["Maggi Gupta Agency se le lo", "gupta", ["maggi"]],
    ["Parle-G शर्मा से मंगा लो", "sharma", ["parle-g"]],
    ["ये Sharma से मंगाओ", "sharma", []],
  ])("%s moves a line", (said, id, words) => {
    const move = moveCommandOf(said, DISTRIBUTORS);
    expect(move?.distributor.id).toBe(id);
    expect(move?.productWords).toEqual(words);
  });

  it.each(["Maggi 2 carton Gupta से मंगाओ", "Gupta से", "Maggi Gupta", "Gupta को भेज दो", "Maggi 2 carton"])(
    "%s does not",
    (said) => {
      expect(moveCommandOf(said, DISTRIBUTORS)).toBeNull();
    },
  );
});

describe("the commands in Gujarati (Plan 03, step 5)", () => {
  it.each(["thai gayu", "થઈ ગયું", "થઇ ગયું.", "બસ", "etlu j", "એટલું જ"])("%s finishes the list", (said) => {
    expect(isDonePhrase(said)).toBe(true);
  });

  it.each(["mokli do", "મોકલી દો", "હા મોકલી દો", "બંને મોકલી દો", "ઓર્ડર કરી દો", "મોકલો"])("%s sends", (said) => {
    expect(isSendPhrase(said)).toBe(true);
  });

  it.each(["મોકલી ના દો નથી", "નહીં મોકલો", "Maggi 2 carton મોકલી દો", "થોભો"])("%s does not send", (said) => {
    expect(isSendPhrase(said)).toBe(false);
  });

  it.each(["હા", "haa", "બરાબર"])("%s says yes after the readback", (said) => {
    expect(isConfirmPhrase(said)).toBe(true);
  });

  it.each(["kadhi nakho", "કાઢી નાખો", "નથી જોઈતું", "nathi joitu"])("%s takes the line off", (said) => {
    expect(isRemovePhrase(said)).toBe(true);
  });

  it.each(["paachhu karo", "પાછું કરો", "પહેલા જેવું"])("%s undoes the last change", (said) => {
    expect(isUndoPhrase(said)).toBe(true);
  });

  it.each(["બધું સંભળાવો", "aakho order vaancho"])("%s reads every line", (said) => {
    expect(isReadAllPhrase(said)).toBe(true);
  });

  it("names a distributor in Gujarati script, sends to one, and moves a line", () => {
    const sharma = { id: "s", name: "Sharma Traders" };
    const gupta = { id: "g", name: "Gupta Agency" };
    expect(distributorNamed("શર્મા", [sharma, gupta])).toBe(sharma);
    expect(sendTargetOf("ફક્ત Sharma ને મોકલી દો", [sharma, gupta])).toBe(sharma);
    expect(moveCommandOf("Maggi Gupta pasethi mangavo", [sharma, gupta])).toEqual({
      distributor: gupta,
      productWords: ["maggi"],
    });
    expect(moveCommandOf("Maggi ગુપ્તા થી મંગાવો", [sharma, gupta])?.distributor).toBe(gupta);
  });
});

describe("isUndoPhrase", () => {
  it.each(["वापस", "वापस करो", "wapas kar do", "Undo.", "पहले जैसा करो"])("%s undoes the last change", (said) => {
    expect(isUndoPhrase(said)).toBe(true);
  });

  it.each(["Maggi वापस लो", "वापस भेजो", "", "बस"])("%s does not", (said) => {
    expect(isUndoPhrase(said)).toBe(false);
  });
});

describe("isRemovePhrase", () => {
  it.each(["हटा दो", "Hata do.", "नहीं चाहिए", "remove kar do"])("%s takes the line off", (said) => {
    expect(isRemovePhrase(said)).toBe(true);
  });

  it.each(["Maggi हटा दो", "Sharma Traders", "हाँ", ""])("%s does not", (said) => {
    expect(isRemovePhrase(said)).toBe(false);
  });
});

describe("sentencesOf", () => {
  it("splits a reply where each sentence ends, so the first can play at once", () => {
    expect(sentencesOf("ठीक है। Sharma Traders को 3 item। कुल लगभग 2160 रुपये का order है। भेज दूं?")).toEqual([
      "ठीक है।",
      "Sharma Traders को 3 item।",
      "कुल लगभग 2160 रुपये का order है।",
      "भेज दूं?",
    ]);
  });

  it("keeps a number with a point whole, and a single sentence as it is", () => {
    expect(sentencesOf("Frooti 1.5 लीटर, 2 piece।")).toEqual(["Frooti 1.5 लीटर, 2 piece।"]);
    expect(sentencesOf("Maggi कितने packet?")).toEqual(["Maggi कितने packet?"]);
    expect(sentencesOf("")).toEqual([]);
  });
});

describe("spokenUnits", () => {
  it("says units as words, so the voice does not read g as a letter", () => {
    expect(spokenUnits("Parle-G 65 g, 20 piece")).toBe("Parle-G 65 ग्राम, 20 piece");
    expect(spokenUnits("Surf Excel Matic 1 kg या 2kg?")).toBe("Surf Excel Matic 1 किलो या 2 किलो?");
    expect(spokenUnits("Frooti 150 ml और 1.2 litre")).toBe("Frooti 150 एमएल और 1.2 लीटर");
    expect(spokenUnits("भेज दूं? भेज दो बोलिये।")).toBe("भेज दूं? भेज दो बोलिये।");
  });
});

describe("asciiDigits", () => {
  it("reads Devanagari and Gujarati digits as ASCII ones", () => {
    expect(asciiDigits("Maggi २ carton")).toBe("Maggi 2 carton");
    expect(asciiDigits("१२ piece")).toBe("12 piece");
    expect(asciiDigits("૨૫ packet")).toBe("25 packet");
    expect(asciiDigits("Parle-G 70 g")).toBe("Parle-G 70 g");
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
  const sharma = (overrides: Partial<SavedLine> = {}) => line({ distributor_id: SHARMA.id, ...overrides });
  const gupta = (overrides: Partial<SavedLine> = {}) => line({ distributor_id: GUPTA.id, ...overrides });

  it("says each distributor's count and the total, from the saved rows", () => {
    const lines = [...Array.from({ length: 8 }, () => sharma()), ...Array.from({ length: 4 }, () => gupta())];
    expect(summariseOrder(order(lines, 18400.4))).toEqual({
      ok: true,
      summary_hi: "Sharma Traders को 8 items, Gupta Agency को 4 items, कुल लगभग ₹18,400. भेज दूं?",
      speech_text: "ठीक है। Sharma Traders को 8 item और Gupta Agency को 4 item। कुल लगभग 18400 रुपये का order है। भेज दूं?",
    });
  });

  it("leaves out a distributor with nothing on the order", () => {
    const two = summariseOrder(order([gupta(), gupta()], 2880));
    expect(two.ok && two.summary_hi).toBe("Gupta Agency को 2 items, कुल लगभग ₹2,880. भेज दूं?");
    const one = summariseOrder(order([sharma()], 1440));
    expect(one.ok && one.summary_hi).toBe("Sharma Traders को 1 item, कुल लगभग ₹1,440. भेज दूं?");
  });

  it("ends by asking to send, on screen and aloud", () => {
    const result = summariseOrder(order([sharma(), gupta()], 1440));
    expect(result.ok && result.summary_hi).toContain("भेज दूं?");
    expect(result.ok && result.summary_hi.endsWith("भेज दूं?")).toBe(true);
    expect(result.ok && result.speech_text.endsWith("भेज दूं?")).toBe(true);
    expect(result.ok && result.summary_hi.length).toBeLessThan(160);
  });

  it("refuses an empty order, an open question, or a line still waiting on a distributor", () => {
    expect(summariseOrder(order([], 0))).toEqual({ ok: false, reason: "empty" });
    const open = sharma({ quantity: null, clarification: { question_hi: "कितने?", options: [] } });
    expect(summariseOrder(order([sharma(), open], 1440))).toEqual({ ok: false, reason: "open_questions" });
    expect(summariseOrder(order([sharma(), line({ distributor_id: null })], 1440))).toEqual({
      ok: false,
      reason: "open_questions",
    });
  });
});

describe("sentSpeech", () => {
  it("says what went to whom, then that it went", () => {
    expect(
      sentSpeech([
        { name: "Sharma Traders", items: 3, total: 2160.4 },
        { name: "Gupta Agency", items: 2, total: 740 },
      ]),
    ).toBe(
      "ठीक है। Sharma Traders को 3 item, लगभग 2160 रुपये का। Gupta Agency को 2 item, लगभग 740 रुपये का। दोनों order भेज दिए।",
    );
    expect(sentSpeech([{ name: "Gupta Agency", items: 1, total: 920 }])).toBe(
      "ठीक है। Gupta Agency को 1 item, लगभग 920 रुपये का। Order भेज दिया।",
    );
  });

  it("leaves out a value it does not know", () => {
    expect(sentSpeech([{ name: "Sharma Traders", items: 1, total: null }])).toBe(
      "ठीक है। Sharma Traders को 1 item। Order भेज दिया।",
    );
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
