"use client";

import { useLang, type Lang } from "@/lib/i18n";

/** Each language is named in its own script (Plan 03, decision 3). */
const CHOICES: { lang: Lang; html: string; short: string; full: string }[] = [
  { lang: "hinglish", html: "hi-Latn", short: "Hi", full: "Hinglish" },
  { lang: "en", html: "en", short: "En", full: "English" },
  { lang: "gu", html: "gu", short: "ગુ", full: "ગુજરાતી" },
];

/** Hinglish (the default), English or Gujarati for the screens. */
export function LanguageSwitch({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  const { lang, setLang } = useLang();
  return (
    <div
      role="group"
      aria-label="Language"
      className={`no-print inline-flex shrink-0 gap-0.5 rounded-xl border border-line bg-surface-2 p-0.5 ${className}`}
    >
      {CHOICES.map((choice) => (
        <button
          key={choice.lang}
          type="button"
          lang={choice.html}
          aria-pressed={lang === choice.lang}
          aria-label={choice.full}
          onClick={() => setLang(choice.lang)}
          className={`rounded-[10px] font-semibold transition-colors ${
            compact ? "min-h-8 min-w-8 px-1.5 text-xs" : "min-h-9 flex-1 px-2 text-sm"
          } ${lang === choice.lang ? "bg-surface text-ink shadow-card" : "text-ink-3 hover:text-ink"}`}
        >
          {compact ? choice.short : choice.full}
        </button>
      ))}
    </div>
  );
}
