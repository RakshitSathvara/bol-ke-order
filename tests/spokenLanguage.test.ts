import { describe, expect, it } from "vitest";
import {
  LANGUAGE_CUTOFF,
  SPOKEN_LANGUAGES,
  fallbackLanguage,
  isSpokenLanguage,
  languageToRetry,
} from "@/lib/stt/language";

const allThree = { languages: SPOKEN_LANGUAGES, fallback: "hi-IN" as const };
const guess = (languageCode: string | null, languageProbability: number | null) => ({ languageCode, languageProbability });

describe("languageToRetry", () => {
  it("takes a sure guess in one of the shop's languages", () => {
    expect(languageToRetry(guess("gu-IN", 0.93), allThree)).toBeNull();
    expect(languageToRetry(guess("en-IN", LANGUAGE_CUTOFF), allThree)).toBeNull();
  });

  it("hears a guess below the cut-off again in the last language that passed", () => {
    expect(languageToRetry(guess("gu-IN", 0.67), allThree)).toBe("hi-IN");
    expect(languageToRetry(guess("en-IN", 0.6), { ...allThree, fallback: "gu-IN" })).toBe("gu-IN");
  });

  it("hears a language the shop does not speak again, however sure the guess", () => {
    // Short Hindi clips came back as Punjabi in November.
    expect(languageToRetry(guess("pa-IN", 0.99), allThree)).toBe("hi-IN");
    expect(languageToRetry(guess("gu-IN", 0.97), { languages: ["hi-IN", "en-IN"], fallback: "hi-IN" })).toBe("hi-IN");
  });

  it("hears a clip with no guess, or no confidence, again", () => {
    expect(languageToRetry(guess(null, null), allThree)).toBe("hi-IN");
    expect(languageToRetry(guess("gu-IN", null), allThree)).toBe("hi-IN");
  });

  it("keeps a doubtful guess that already is the fallback, with no second call", () => {
    expect(languageToRetry(guess("hi-IN", 0.5), allThree)).toBeNull();
    expect(languageToRetry(guess("gu-IN", 0.6), { ...allThree, fallback: "gu-IN" })).toBeNull();
  });
});

describe("fallbackLanguage", () => {
  const shop = { languages: ["hi-IN", "gu-IN"] as const, start: "gu-IN" as const };

  it("is the last language a clip was heard in", () => {
    expect(fallbackLanguage("hi-IN", shop)).toBe("hi-IN");
  });

  it("is the starting language before any clip, or when the shop no longer speaks the last one", () => {
    expect(fallbackLanguage(null, shop)).toBe("gu-IN");
    expect(fallbackLanguage("en-IN", shop)).toBe("gu-IN");
    expect(fallbackLanguage("pa-IN", shop)).toBe("gu-IN");
  });
});

describe("isSpokenLanguage", () => {
  it("knows the three languages and nothing else", () => {
    expect(SPOKEN_LANGUAGES.every(isSpokenLanguage)).toBe(true);
    expect(isSpokenLanguage("pa-IN")).toBe(false);
    expect(isSpokenLanguage(null)).toBe(false);
  });
});
