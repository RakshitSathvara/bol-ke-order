"use client";

import { useState, type FormEvent } from "react";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/validate";
import { send } from "@/lib/client/api";
import { useT } from "@/lib/i18n";
import { Button, Card, Field, inputClass } from "./ui";

/** "Change my password", for whichever site's account is signed in. */
export function PasswordCard({ endpoint }: { endpoint: string }) {
  const t = useT();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNote(null);
    const result = await send("POST", endpoint, { current_password: current, new_password: next });
    setBusy(false);
    if (result.ok) {
      setCurrent("");
      setNext("");
      setNote({ tone: "ok", text: "Password changed" });
    } else {
      setNote({
        tone: "bad",
        text:
          result.field === "current_password"
            ? "The current password is wrong."
            : result.field === "new_password"
              ? "The new password must be at least {n} characters."
              : "Could not change the password. Please try again.",
      });
    }
  }

  return (
    <Card as="form" onSubmit={submit} className="space-y-4 p-5 lg:p-6">
      <div>
        <h2 className="text-lg font-bold">{t("Change password")}</h2>
        <p className="text-sm text-ink-2">{t("Use at least {n} characters.", { n: MIN_PASSWORD_LENGTH })}</p>
      </div>
      <Field label={t("Current password")}>
        <input
          className={inputClass}
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
          required
        />
      </Field>
      <Field label={t("New password")}>
        <input
          className={inputClass}
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          value={next}
          onChange={(event) => setNext(event.target.value)}
          required
        />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="secondary" disabled={busy}>
          {t("Change password")}
        </Button>
        {note && (
          <span
            role="status"
            className={`text-sm font-semibold ${note.tone === "ok" ? "text-brand" : "text-danger"}`}
          >
            {t(note.text, { n: MIN_PASSWORD_LENGTH })}
          </span>
        )}
      </div>
    </Card>
  );
}
