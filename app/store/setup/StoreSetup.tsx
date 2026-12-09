"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LanguagesPicker, type LanguageChoice } from "@/components/LanguagesPicker";
import { SetupFrame } from "@/components/SetupFrame";
import { ShopItemsPicker } from "@/components/ShopItemsPicker";
import { StoreLinksPanel } from "@/components/StoreLinks";
import { Button, Card, Field, LoadError, Skeleton, inputClass } from "@/components/ui";
import { formatPhone } from "@/lib/auth/phone";
import { send, useResource } from "@/lib/client/api";
import { useT } from "@/lib/i18n";
import type { StoreSetupState } from "@/lib/setup/types";

const FIELD_ERRORS: Record<string, string> = {
  shop_name: "Enter the shop's name.",
  address: "Enter the address.",
  languages: "Choose at least one language.",
  language_code: "Choose at least one language.",
};

/** Screen 1, Dukaan: name, address and the languages he orders in. */
function ShopStep({ state, onSaved }: { state: StoreSetupState; onSaved: (next: StoreSetupState) => void }) {
  const t = useT();
  const [name, setName] = useState(state.shop?.name ?? "");
  const [address, setAddress] = useState(state.shop?.address ?? "");
  const [choice, setChoice] = useState<LanguageChoice>({
    languages: state.shop?.languages ?? ["hi-IN"],
    start: state.shop?.language_code ?? "hi-IN",
  });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const result = await send<StoreSetupState>("POST", "/api/store/setup", {
      shop_name: name,
      address,
      languages: choice.languages,
      language_code: choice.start,
    });
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setProblem(t(FIELD_ERRORS[result.field ?? ""] ?? "Something went wrong. Try again."));
  }

  return (
    <Card as="form" onSubmit={submit} className="space-y-4 p-5">
      <Field label={t("Shop name")}>
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required autoFocus />
      </Field>
      <Field label={t("Address")} hint={t("Street, area and town")}>
        <textarea
          className={`${inputClass} min-h-20 py-2.5`}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          maxLength={300}
          required
        />
      </Field>
      <LanguagesPicker value={choice} onChange={setChoice} />
      <p className="text-sm text-ink-3">{t("Your number: {phone}", { phone: formatPhone(state.phone) })}</p>
      {problem && (
        <p role="alert" className="text-sm font-medium text-danger">
          {problem}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {t("Next")}
      </Button>
    </Card>
  );
}

const STEPS = 3;

/**
 * The store's first-time setup (Plan 04, steps 5 and 9), in Hinglish and
 * Gujarati. Screen 1 makes the shop; screen 2 asks its distributors; screen 3,
 * which can be skipped, picks its groceries. Finishing opens the order page.
 */
export function StoreSetup() {
  const t = useT();
  const setup = useResource<StoreSetupState>("/api/store/setup");
  const [step, setStep] = useState<1 | 2 | 3 | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const state = setup.data;

  async function finish() {
    setFinishing(true);
    setProblem(null);
    const result = await send<{ next: string }>("POST", "/api/store/setup/done");
    if (result.ok) {
      window.location.assign(result.data.next);
      return;
    }
    setFinishing(false);
    setProblem(t("Something went wrong. Try again."));
  }

  // Finished on another device: say so to this one's cookie, and go on.
  useEffect(() => {
    if (!state?.done) return;
    void send<{ next: string }>("POST", "/api/store/setup/done").then((result) => {
      window.location.assign(result.ok ? result.data.next : "/store/login");
    });
  }, [state?.done]);

  if (setup.error && !state) {
    return (
      <SetupFrame site="store" step={1} steps={STEPS} title={t("Your shop")}>
        <LoadError onRetry={setup.reload} />
      </SetupFrame>
    );
  }
  if (!state || (state.done && step === null)) {
    return (
      <SetupFrame site="store" step={1} steps={STEPS} title={t("Your shop")}>
        <Skeleton className="h-96" />
      </SetupFrame>
    );
  }

  const current = step ?? (state.shop ? 2 : 1);
  if (current === 1) {
    return (
      <SetupFrame
        site="store"
        step={1}
        steps={STEPS}
        title={t("Your shop")}
        subtitle={t("Distributors see this name and address once they are linked to you.")}
      >
        <ShopStep
          state={state}
          onSaved={(next) => {
            setup.setData(next);
            setStep(2);
          }}
        />
      </SetupFrame>
    );
  }

  if (current === 2) {
    return (
      <SetupFrame
        site="store"
        step={2}
        steps={STEPS}
        title={t("Your distributors")}
        subtitle={t("You can add distributors later on the Shop screen.")}
      >
        <StoreLinksPanel />
        <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
          <Button size="lg" className="flex-1" onClick={() => setStep(3)}>
            {t("Next")}
          </Button>
          <Button variant="secondary" size="lg" onClick={() => setStep(1)}>
            {t("Back")}
          </Button>
        </div>
      </SetupFrame>
    );
  }

  return (
    <SetupFrame
      site="store"
      step={3}
      steps={STEPS}
      title={t("Your groceries")}
      subtitle={t("Tick what you usually stock. The app listens for these names first. You can still order anything else.")}
    >
      <ShopItemsPicker saveLabel={t("Save and open the order page")} onSaved={() => void finish()} />
      {problem && (
        <p role="alert" className="mt-4 text-sm font-medium text-danger">
          {problem}
        </p>
      )}
      <div className="mt-3 flex flex-col gap-2 sm:flex-row-reverse">
        <Button variant="secondary" size="lg" className="flex-1" disabled={finishing} onClick={() => void finish()}>
          {t("Skip: open the order page")}
        </Button>
        <Button variant="ghost" size="lg" onClick={() => setStep(2)}>
          {t("Back")}
        </Button>
      </div>
    </SetupFrame>
  );
}
