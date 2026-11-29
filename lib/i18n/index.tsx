"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { EN, GU, HINGLISH } from "./dictionary";

/**
 * Three languages for the screens (Plan 03, decision 3): Hinglish in Latin
 * script, the default; English; and Gujarati.
 *
 * Text is written in the code once, in English or in Devanagari Hindi. EN
 * gives the English of text written in Hindi; HINGLISH and GU are keyed by
 * the text as it is written. Text that HINGLISH or GU does not have yet is
 * shown in English, so a screen not translated yet reads in English and never
 * goes blank. The order page is translated in full.
 *
 * This covers the screens only. What the app says aloud, and what it hears,
 * stays Hindi and Hinglish whichever language the screen is in; on screen,
 * that Hindi is written in Latin letters (lib/i18n/latin.ts).
 */

export type Lang = "hinglish" | "en" | "gu";
export const LANGS: readonly Lang[] = ["hinglish", "en", "gu"];
export const DEFAULT_LANG: Lang = "hinglish";
const STORAGE_KEY = "bko_lang";
const CHANGED = "bko-lang-changed";
/** The page's lang attribute for each. */
const HTML_LANG: Record<Lang, string> = { hinglish: "hi-Latn", en: "en", gu: "gu" };

export type Translate = ((text: string, values?: Record<string, string | number>) => string) & {
  /** The language in use, for dates and other things that are formatted rather than looked up. */
  lang: Lang;
};

const lookup = (dictionary: Record<string, string>, text: string): string | undefined =>
  Object.hasOwn(dictionary, text) ? dictionary[text] : undefined;

/** Looks a string up for a language and fills in {placeholders}. Pure, so it is tested. */
export function translate(
  lang: Lang,
  text: string,
  values?: Record<string, string | number>,
): string {
  const english = lookup(EN, text) ?? text;
  const found =
    lang === "hinglish"
      ? (lookup(HINGLISH, text) ?? english)
      : lang === "gu"
        ? (lookup(GU, text) ?? english)
        : english;
  if (!values) return found;
  return found.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in values ? String(values[name]) : whole,
  );
}

function readStored(): Lang {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    // "hi", the Devanagari Hindi that Hinglish replaced, opens in Hinglish.
    return LANGS.includes(stored as Lang) ? (stored as Lang) : DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG; // storage blocked: stay in the default
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

const LanguageContext = createContext<{ lang: Lang; setLang: (lang: Lang) => void }>({
  lang: DEFAULT_LANG,
  setLang: () => {},
});

/** Remembers the chosen language on this device and shares it with every screen. */
export function LanguageProvider({ children }: { children: ReactNode }) {
  // The server always renders the default; the saved choice applies once the page is live.
  const lang = useSyncExternalStore(subscribe, readStored, () => DEFAULT_LANG);

  const setLang = useCallback((next: Lang) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Not remembered, but it still applies to this page.
    }
    window.dispatchEvent(new Event(CHANGED));
  }, []);

  useEffect(() => {
    document.documentElement.lang = HTML_LANG[lang];
  }, [lang]);

  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLang(): { lang: Lang; setLang: (lang: Lang) => void } {
  return useContext(LanguageContext);
}

/** The translate function for the current language. */
export function useT(): Translate {
  const { lang } = useContext(LanguageContext);
  return useMemo(
    () =>
      Object.assign(
        (text: string, values?: Record<string, string | number>) => translate(lang, text, values),
        { lang },
      ),
    [lang],
  );
}
