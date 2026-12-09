"use client";

import { SPOKEN_LANGUAGES, SPOKEN_LANGUAGE_NAMES, type SpokenLanguage } from "@/lib/stt/language";
import { useT } from "@/lib/i18n";
import { Field, inputClass } from "./ui";

/** What each choice covers, under its name. */
const LANGUAGE_HINTS: Record<SpokenLanguage, string | null> = {
  "hi-IN": "Hindi, or Hindi with English words",
  "gu-IN": "Gujarati, or Gujarati with English words",
  "en-IN": null,
};

export type LanguageChoice = { languages: SpokenLanguage[]; start: SpokenLanguage };

/**
 * The languages a shop orders in, and the one to start in (Plan 03, step 5).
 * Controlled: the Shop screen and the store's setup each save it their own way.
 */
export function LanguagesPicker({ value, onChange }: { value: LanguageChoice; onChange: (next: LanguageChoice) => void }) {
  const t = useT();
  const { languages, start } = value;

  function toggle(code: SpokenLanguage) {
    const next = languages.includes(code)
      ? languages.filter((one) => one !== code)
      : SPOKEN_LANGUAGES.filter((one) => one === code || languages.includes(one));
    if (next.length === 0) return; // one always stays
    onChange({ languages: next, start: next.includes(start) ? start : next[0] });
  }

  return (
    <>
      <fieldset className="space-y-2">
        <legend className="mb-1.5 block text-sm font-semibold text-ink-2">{t("Languages you order in")}</legend>
        {SPOKEN_LANGUAGES.map((code) => {
          const only = languages.length === 1 && languages[0] === code;
          const hint = LANGUAGE_HINTS[code];
          return (
            <label
              key={code}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-line px-3.5 py-2 transition-colors has-checked:border-brand has-checked:bg-brand-soft/60"
            >
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-brand"
                checked={languages.includes(code)}
                disabled={only}
                onChange={() => toggle(code)}
              />
              <span className="min-w-0">
                <span className="block font-medium">{t(SPOKEN_LANGUAGE_NAMES[code])}</span>
                {hint && <span className="block text-sm text-ink-3">{t(hint)}</span>}
              </span>
            </label>
          );
        })}
      </fieldset>
      {languages.length > 1 && (
        <Field
          label={t("Starting language")}
          hint={t("When the app can't tell a clip's language, it uses the last one it was sure of, or this one.")}
        >
          <select
            className={inputClass}
            value={start}
            onChange={(event) => onChange({ languages, start: event.target.value as SpokenLanguage })}
          >
            {languages.map((code) => (
              <option key={code} value={code}>
                {t(SPOKEN_LANGUAGE_NAMES[code])}
              </option>
            ))}
          </select>
        </Field>
      )}
    </>
  );
}
