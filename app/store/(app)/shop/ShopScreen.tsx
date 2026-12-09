"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ChevronRightIcon, PulseIcon } from "@/components/icons";
import { Button, Card, Field, LoadError, PageHeader, Pill, Skeleton, inputClass } from "@/components/ui";
import { send, useResource } from "@/lib/client/api";
import { REMINDER_TYPES, type ReminderType } from "@/lib/reminders/compute";
import type { ShopInfo } from "@/lib/shop/types";
import { SPOKEN_LANGUAGES, SPOKEN_LANGUAGE_NAMES, type SpokenLanguage } from "@/lib/stt/language";
import { useT } from "@/lib/i18n";

/** What each choice covers, under its name. */
const LANGUAGE_HINTS: Record<SpokenLanguage, string | null> = {
  "hi-IN": "Hindi, or Hindi with English words",
  "gu-IN": "Gujarati, or Gujarati with English words",
  "en-IN": null,
};

/**
 * The languages the shop orders in (Plan 03, step 5). The order page hears
 * each clip in whichever of them was spoken, and never in any other.
 */
function LanguagesForm({ info, onSaved }: { info: ShopInfo; onSaved: (next: ShopInfo) => void }) {
  const t = useT();
  const [languages, setLanguages] = useState<SpokenLanguage[]>(info.shop.languages);
  const [start, setStart] = useState<SpokenLanguage>(info.shop.language_code);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  function toggle(code: SpokenLanguage) {
    const next = languages.includes(code)
      ? languages.filter((one) => one !== code)
      : SPOKEN_LANGUAGES.filter((one) => one === code || languages.includes(one));
    if (next.length === 0) return; // one always stays
    setLanguages(next);
    if (!next.includes(start)) setStart(next[0]);
    setNote(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNote(null);
    const result = await send<ShopInfo>("PATCH", "/api/store/shop", { languages, language_code: start });
    setBusy(false);
    if (result.ok) {
      onSaved(result.data);
      setNote({ tone: "ok", text: t("Save हो गया") });
    } else setNote({ tone: "bad", text: t("Save नहीं हुआ, फिर कोशिश कीजिये") });
  }

  return (
    <Card as="form" onSubmit={submit} className="space-y-4 p-5 lg:p-6">
      <div>
        <h2 className="text-lg font-bold">{t("Languages")}</h2>
        <p className="text-sm text-ink-2">{t("The order page hears each clip in whichever of these you speak.")}</p>
      </div>
      <fieldset className="space-y-2">
        <legend className="sr-only">{t("Languages you order in")}</legend>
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
      <Field
        label={t("Starting language")}
        hint={t("When the app can't tell a clip's language, it uses the last one it was sure of, or this one.")}
      >
        <select className={inputClass} value={start} onChange={(event) => setStart(event.target.value as SpokenLanguage)}>
          {languages.map((code) => (
            <option key={code} value={code}>
              {t(SPOKEN_LANGUAGE_NAMES[code])}
            </option>
          ))}
        </select>
      </Field>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={busy}>
          {t("Save कीजिये")}
        </Button>
        {note && (
          <span role="status" className={`text-sm font-semibold ${note.tone === "ok" ? "text-brand" : "text-danger"}`}>
            {note.text}
          </span>
        )}
      </div>
    </Card>
  );
}

const REMINDER_LABEL: Record<ReminderType, string> = {
  late: "A delivery is late",
  delivery: "A delivery is expected today",
  back: "A pending item is back in stock",
  low: "Shop stock is low",
  month: "The monthly draft is ready",
  season: "Goods for the season",
};

/** Each type of reminder on or off; saved at once. */
function RemindersCard() {
  const t = useT();
  const reminders = useResource<{ off: string[] }>("/api/store/reminders");
  const [failed, setFailed] = useState(false);
  const data = reminders.data;
  if (!data) return reminders.error ? <LoadError onRetry={reminders.reload} /> : <Skeleton className="h-72" />;

  async function toggle(type: ReminderType) {
    const before = data!;
    const off = before.off.includes(type) ? before.off.filter((one) => one !== type) : [...before.off, type];
    reminders.setData({ ...before, off });
    const result = await send("PUT", "/api/store/reminders", { off });
    setFailed(!result.ok);
    if (!result.ok) reminders.setData(before);
  }

  return (
    <Card className="p-5 lg:p-6">
      <h2 className="text-lg font-bold">{t("Reminders")}</h2>
      <p className="text-sm text-ink-2">{t("Shown and spoken once each, while the app is open.")}</p>
      <ul className="mt-3">
        {REMINDER_TYPES.map((type) => (
          <li key={type}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-brand"
                checked={!data.off.includes(type)}
                onChange={() => void toggle(type)}
              />
              <span className="font-medium">{t(REMINDER_LABEL[type])}</span>
            </label>
          </li>
        ))}
      </ul>
      {failed && (
        <p role="status" className="text-sm font-semibold text-danger">
          {t("Save नहीं हुआ, फिर कोशिश कीजिये")}
        </p>
      )}
    </Card>
  );
}

const FIELD_ERRORS: Record<string, string> = {
  shop_name: "दुकान का नाम लिखिये",
  owner_phone: "Phone number में 8 से 15 अंक होने चाहिए",
};

function ShopForm({ info, onSaved }: { info: ShopInfo; onSaved: (next: ShopInfo) => void }) {
  const t = useT();
  const [shopName, setShopName] = useState(info.shop.name);
  const [ownerPhone, setOwnerPhone] = useState(info.shop.owner_phone ?? "");
  const [busy, setBusy] = useState(false);
  const [badField, setBadField] = useState<string | null>(null);
  const [note, setNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setBadField(null);
    setNote(null);
    const result = await send<ShopInfo>("PATCH", "/api/store/shop", {
      shop_name: shopName,
      owner_phone: ownerPhone,
    });
    setBusy(false);
    if (result.ok) {
      onSaved(result.data);
      setNote({ tone: "ok", text: t("Save हो गया") });
    } else if (result.field) setBadField(result.field);
    else setNote({ tone: "bad", text: t("Save नहीं हुआ, फिर कोशिश कीजिये") });
  }

  return (
    <Card as="form" onSubmit={submit} className="space-y-4 p-5 lg:p-6">
      <div>
        <h2 className="text-lg font-bold">{t("दुकान")}</h2>
        <p className="text-sm text-ink-2">{t("Distributor को order पर यही नाम दिखता है।")}</p>
      </div>
      <Field label={t("दुकान का नाम")} error={badField === "shop_name" ? t(FIELD_ERRORS.shop_name) : null}>
        <input className={inputClass} value={shopName} onChange={(e) => setShopName(e.target.value)} maxLength={80} required />
      </Field>
      <Field label={t("मालिक का phone")} hint={t("ज़रूरी नहीं")} error={badField === "owner_phone" ? t(FIELD_ERRORS.owner_phone) : null}>
        <input className={inputClass} type="tel" inputMode="tel" autoComplete="tel" value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} />
      </Field>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={busy}>
          {t("Save कीजिये")}
        </Button>
        {note && (
          <span role="status" className={`text-sm font-semibold ${note.tone === "ok" ? "text-brand" : "text-danger"}`}>
            {note.text}
          </span>
        )}
      </div>
    </Card>
  );
}

export function ShopScreen() {
  const t = useT();
  const shop = useResource<ShopInfo>("/api/store/shop");
  const health = useResource<{ ok: boolean; db: boolean }>("/api/health");
  const info = shop.data;

  const services = info
    ? [
        { name: t("आवाज़ सुनना और बोलना"), detail: "Sarvam", on: info.services.speech, off: t("जुड़ा नहीं") },
        { name: t("Order समझना"), detail: "Claude", on: info.services.parsing, off: t("जुड़ा नहीं") },
        { name: t("Orders का हिसाब"), detail: "Database", on: health.data?.db ?? false, off: health.loading ? t("देख रहा हूँ…") : t("बंद है") },
      ]
    : [];

  return (
    <>
      <PageHeader title={t("दुकान")} subtitle={t("दुकान की जानकारी और app की हालत।")} />

      {shop.error && !info ? (
        <LoadError onRetry={shop.reload} />
      ) : !info ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <ShopForm info={info} onSaved={(next) => shop.setData(next)} />
          <LanguagesForm info={info} onSaved={(next) => shop.setData(next)} />

          <Card className="p-5 lg:p-6">
            <h2 className="text-lg font-bold">{t("Distributors")}</h2>
            <p className="text-sm text-ink-2">{t("आपके orders इन्हीं के पास जाते हैं।")}</p>
            <ul className="mt-4 divide-y divide-line">
              {info.distributors.map((distributor) => (
                <li key={distributor.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-[17px] font-medium">{distributor.name}</p>
                  <p className="text-sm tabular-nums text-ink-3">
                    {t("WhatsApp")} {distributor.whatsapp_number}
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-ink-3">
              {t("यह जानकारी distributor अपनी site से बदलते हैं।")}
            </p>
          </Card>

          <div className="space-y-6">
            <RemindersCard />
            <Card className="overflow-hidden">
              <h2 className="border-b border-line px-5 py-4 text-lg font-bold lg:px-6">{t("App की हालत")}</h2>
              <ul>
                {services.map((service) => (
                  <li
                    key={service.name}
                    className="flex items-center justify-between gap-3 border-b border-line px-5 py-3 last:border-b-0 lg:px-6"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{service.name}</p>
                      <p className="text-sm text-ink-3">{service.detail}</p>
                    </div>
                    {service.on ? <Pill tone="brand">{t("चालू है")}</Pill> : <Pill tone="warn">{service.off}</Pill>}
                  </li>
                ))}
              </ul>
            </Card>

            <Card className="overflow-hidden">
              <Link
                href="/store/activity"
                className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-surface-2 lg:px-6"
              >
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft text-brand">
                  <PulseIcon />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{t("Activity")}</span>
                  <span className="block text-sm text-ink-3">{t("App ने क्या सुना और कितनी जल्दी समझा")}</span>
                </span>
                <ChevronRightIcon size={18} className="text-ink-3" />
              </Link>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
