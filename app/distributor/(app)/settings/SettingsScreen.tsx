"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AlertIcon, LogoutIcon } from "@/components/icons";
import { PasswordCard } from "@/components/PasswordCard";
import { Button, Card, Field, LoadError, PageHeader, Skeleton, inputClass } from "@/components/ui";
import { send, useResource } from "@/lib/client/api";
import type { DistributorProfile } from "@/lib/distributor/types";
import { useT } from "@/lib/i18n";

const PLACEHOLDER_NUMBER = "+910000000000";

function ProfileForm({
  profile,
  onSaved,
}: {
  profile: DistributorProfile;
  onSaved: (next: DistributorProfile) => void;
}) {
  const t = useT();
  const [name, setName] = useState(profile.distributor.name);
  const [whatsapp, setWhatsapp] = useState(profile.distributor.whatsapp_number);
  const [busy, setBusy] = useState(false);
  const [badField, setBadField] = useState<string | null>(null);
  const [note, setNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setBadField(null);
    setNote(null);
    const result = await send<DistributorProfile>("PATCH", "/api/distributor/profile", {
      name,
      whatsapp_number: whatsapp,
    });
    setBusy(false);
    if (result.ok) {
      onSaved(result.data);
      setNote({ tone: "ok", text: t("Saved") });
    } else if (result.field) setBadField(result.field);
    else setNote({ tone: "bad", text: t("Could not save. Please try again.") });
  }

  return (
    <Card as="form" onSubmit={submit} className="space-y-4 p-5 lg:p-6">
      <div>
        <h2 className="text-lg font-bold">{t("Business")}</h2>
        <p className="text-sm text-ink-2">{t("Your shops see this name on their orders.")}</p>
      </div>
      <Field label={t("Business name")} error={badField === "name" ? "Enter your business name." : null}>
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
      </Field>
      <Field
        label={t("WhatsApp number")}
        hint={t("With country code, e.g. +919876543210")}
        error={badField === "whatsapp_number" ? "Start with + and the country code, e.g. +919876543210." : null}
      >
        <input className={inputClass} type="tel" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} required />
      </Field>
      {profile.distributor.whatsapp_number === PLACEHOLDER_NUMBER && (
        <p className="flex items-start gap-2 rounded-xl border border-warn-line bg-warn-soft px-3.5 py-3 text-sm font-medium text-warn">
          <AlertIcon size={18} className="mt-0.5 shrink-0" />
          {t("This is a placeholder number. Replace it with your real one.")}
        </p>
      )}
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={busy}>
          {t("Save")}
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

export function SettingsScreen() {
  const t = useT();
  const router = useRouter();
  const profile = useResource<DistributorProfile>("/api/distributor/profile");
  const data = profile.data;

  async function logout() {
    await send("POST", "/api/auth/logout", { role: "distributor" });
    router.push("/distributor/login");
  }

  return (
    <>
      <PageHeader title={t("Settings")} subtitle={t("Your business details and your login.")} />

      {profile.error && !data ? (
        <LoadError onRetry={profile.reload} />
      ) : !data ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <ProfileForm profile={data} onSaved={(next) => profile.setData(next)} />
          <PasswordCard endpoint="/api/distributor/account/password" />

          <Card className="flex flex-wrap items-center justify-between gap-4 p-5 lg:col-span-2 lg:p-6">
            <div>
              <h2 className="text-lg font-bold">{t("Signed in as {id}", { id: data.account.login_id })}</h2>
              <p className="text-sm text-ink-2">
                {t("Signing out here does not sign anyone out of the store site.")}
              </p>
            </div>
            <Button variant="secondary" onClick={logout}>
              <LogoutIcon size={18} />
              {t("Sign out")}
            </Button>
          </Card>
        </div>
      )}
    </>
  );
}
