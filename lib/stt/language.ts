/**
 * Which language a clip is heard in (Plan 03, step 5).
 *
 * Each clip first goes to speech-to-text with no language, and it guesses one
 * and says how sure it is. The guess is taken when it is one of the shop's
 * languages and at least LANGUAGE_CUTOFF sure. Otherwise the clip is heard
 * again in the last language that passed, so a short "Parle-G be carton" said
 * after Hindi is not written down in Punjabi.
 */

/**
 * The languages a shop can order in. Hindi covers Hinglish: speech-to-text
 * reports Hinglish as Hindi with the English words kept as said, and never
 * names Hinglish itself.
 */
export const SPOKEN_LANGUAGES = ["hi-IN", "gu-IN", "en-IN"] as const;

export type SpokenLanguage = (typeof SPOKEN_LANGUAGES)[number];

/** How the screens name them, in English; looked up through t(). */
export const SPOKEN_LANGUAGE_NAMES: Record<SpokenLanguage, string> = {
  "hi-IN": "Hinglish",
  "gu-IN": "Gujarati",
  "en-IN": "English",
};

/**
 * How sure a guess must be to be taken. Provisional: on the app's own clips of
 * 21 to 28 Nov, 0.85 separated the right guesses (Hindi 0.92 to 1.00, English
 * 0.97) from the wrong ones (Punjabi 0.40 and about 0.74, Gujarati 0.67), but
 * that was 18 clips with almost no real Gujarati. Set it from the recorded
 * shop phrases.
 */
export const LANGUAGE_CUTOFF = 0.85;

export function isSpokenLanguage(code: unknown): code is SpokenLanguage {
  return typeof code === "string" && (SPOKEN_LANGUAGES as readonly string[]).includes(code);
}

/** What speech-to-text said about a clip it heard with no language given. */
export type LanguageGuess = { languageCode: string | null; languageProbability: number | null };

/** What a shop allows, and what to fall back on. */
export type ShopLanguages = {
  languages: readonly SpokenLanguage[];
  /** The last language that passed, or the shop's starting language before any has. */
  fallback: SpokenLanguage;
};

/**
 * null when the guess is taken. Otherwise the language to hear the clip again
 * in. A doubtful guess that already is the fallback is kept as it is: hearing
 * the clip again in the same language would cost a second call for nothing.
 */
export function languageToRetry(guess: LanguageGuess, shop: ShopLanguages): SpokenLanguage | null {
  const { languageCode, languageProbability } = guess;
  if (languageCode === shop.fallback) return null;
  const allowed = isSpokenLanguage(languageCode) && shop.languages.includes(languageCode);
  if (allowed && (languageProbability ?? 0) >= LANGUAGE_CUTOFF) return null;
  return shop.fallback;
}

/**
 * The language to fall back on: the last one a clip of this shop was heard in,
 * when the shop still speaks it, or else its starting language.
 */
export function fallbackLanguage(
  last: string | null,
  shop: { languages: readonly SpokenLanguage[]; start: SpokenLanguage },
): SpokenLanguage {
  return isSpokenLanguage(last) && shop.languages.includes(last) ? last : shop.start;
}
