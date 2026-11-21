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
import { EN, HI } from "./dictionary";

/**
 * Two languages for the screens: English (the default) and Hindi.
 *
 * Text is written in the code once, in whichever language it was first written
 * in, and looked up in a dictionary for the other. `t("Sign out")` gives
 * "Sign out" in English and its Hindi from HI; `t("सुनाइये")` gives "सुनाइये"
 * in Hindi and its English from EN. A string missing from the dictionary is
 * shown as written, so nothing ever goes blank.
 *
 * This covers the screens only. What the app says aloud, and what it hears,
 * stays Hindi and Hinglish whichever language the screen is in.
 */

export type Lang = "en" | "hi";
export const DEFAULT_LANG: Lang = "en";
const STORAGE_KEY = "bko_lang";
const CHANGED = "bko-lang-changed";

export type Translate = ((text: string, values?: Record<string, string | number>) => string) & {
  /** The language in use, for dates and other things that are formatted rather than looked up. */
  lang: Lang;
};

/** Looks a string up for a language and fills in {placeholders}. Pure, so it is tested. */
export function translate(
  lang: Lang,
  text: string,
  values?: Record<string, string | number>,
): string {
  const found = (lang === "en" ? EN[text] : HI[text]) ?? text;
  if (!values) return found;
  return found.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in values ? String(values[name]) : whole,
  );
}

function readStored(): Lang {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "hi" ? "hi" : DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG; // storage blocked: stay in English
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
  // The server always renders English; the saved choice applies once the page is live.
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
    document.documentElement.lang = lang;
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
