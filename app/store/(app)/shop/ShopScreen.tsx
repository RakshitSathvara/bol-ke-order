"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ChevronRightIcon, PulseIcon } from "@/components/icons";
import { LanguagesPicker, type LanguageChoice } from "@/components/LanguagesPicker";
import { StoreLinksPanel } from "@/components/StoreLinks";
import { Button, Card, Field, LoadError, PageHeader, Pill, Skeleton, inputClass } from "@/components/ui";
import { send, useResource } from "@/lib/client/api";
import type { ShopInfo } from "@/lib/shop/types";
import { useT } from "@/lib/i18n";

/**
 * The languages the shop orders in (Plan 03, step 5). The order page hears
 * each clip in whichever of them was spoken, and never in any other.
 */
function LanguagesForm({ info, onSaved }: { info: ShopInfo; onSaved: (next: ShopInfo) => void }) {
  const t = useT();
  const [choice, setChoice] = useState<LanguageChoice>({ languages: info.shop.languages, start: info.shop.language_code });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNote(null);
    const result = await send<ShopInfo>("PATCH", "/api/store/shop", {
      languages: choice.languages,
      language_code: choice.start,
    });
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
      <LanguagesPicker
        value={choice}
        onChange={(next) => {
          setChoice(next);
          setNote(null);
        }}
      />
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

const FIELD_ERRORS: Record<string, string> = {
  shop_name: "दुकान का नाम लिखिये",
  owner_phone: "Phone number में 8 से 15 अंक होने चाहिए",
  address: "The address is too long.",
};

function ShopForm({ info, onSaved }: { info: ShopInfo; onSaved: (next: ShopInfo) => void }) {
  const t = useT();
  const [shopName, setShopName] = useState(info.shop.name);
  const [ownerPhone, setOwnerPhone] = useState(info.shop.owner_phone ?? "");
  const [address, setAddress] = useState(info.shop.address ?? "");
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
      address,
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
      <Field label={t("Address")} hint={t("Shown to a distributor once you are linked.")} error={badField === "address" ? t(FIELD_ERRORS.address) : null}>
        <textarea className={`${inputClass} min-h-20 py-2.5`} value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} />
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
            <p className="mb-4 text-sm text-ink-2">{t("आपके orders इन्हीं के पास जाते हैं।")}</p>
            {/* After an answer the guard's 30 seconds may still hold the old list: reload what reads it. */}
            <StoreLinksPanel demo={info.demo} onChange={() => shop.reload()} />
            <p className="mt-4 text-sm text-ink-3">
              {t("यह जानकारी distributor अपनी site से बदलते हैं।")}
            </p>
          </Card>

          <div className="space-y-6">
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
