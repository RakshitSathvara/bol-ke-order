"use client";

import { useLang, type Lang } from "@/lib/i18n";

const CHOICES: { lang: Lang; short: string; full: string }[] = [
  { lang: "en", short: "EN", full: "English" },
  { lang: "hi", short: "हिं", full: "हिन्दी" },
];

/** English or Hindi for the screens. Each language is named in its own script. */
export function LanguageSwitch({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  const { lang, setLang } = useLang();
  return (
    <div
      role="group"
      aria-label="Language / भाषा"
      className={`no-print inline-flex shrink-0 gap-0.5 rounded-xl border border-line bg-surface-2 p-0.5 ${className}`}
    >
      {CHOICES.map((choice) => (
        <button
          key={choice.lang}
          type="button"
          lang={choice.lang}
          aria-pressed={lang === choice.lang}
          aria-label={choice.full}
          onClick={() => setLang(choice.lang)}
          className={`rounded-[10px] font-semibold transition-colors ${
            compact ? "min-h-8 min-w-9 px-2 text-xs" : "min-h-9 flex-1 px-3 text-sm"
          } ${
            lang === choice.lang
              ? "bg-surface text-ink shadow-card"
              : "text-ink-3 hover:text-ink"
          }`}
        >
          {compact ? choice.short : choice.full}
        </button>
      ))}
    </div>
  );
}
