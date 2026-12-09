"use client";

import { useEffect, useState, type FormEvent } from "react";
import { SetupFrame } from "@/components/SetupFrame";
import { SharedCataloguePicker } from "@/components/SharedCataloguePicker";
import { AddShopForm, AskingShops, InvitedShops, asking } from "@/components/ShopLinks";
import { Button, Card, Field, LoadError, Skeleton, inputClass } from "@/components/ui";
import { formatPhone } from "@/lib/auth/phone";
import { send, useResource } from "@/lib/client/api";
import type { ShopList } from "@/lib/distributor/types";
import { useT } from "@/lib/i18n";
import type { DistributorSetupState } from "@/lib/setup/types";

const STEPS = 3;

const FIELD_ERRORS: Record<string, string> = {
  name: "Enter your business name.",
  address: "Enter the address.",
  whatsapp_number: "Start with + and the country code, e.g. +919876543210.",
};

/** Screen 1, Business: name, address and WhatsApp number, which starts as the number signed in with. */
function BusinessStep({ state, onSaved }: { state: DistributorSetupState; onSaved: (next: DistributorSetupState) => void }) {
  const t = useT();
  const [name, setName] = useState(state.business?.name ?? "");
  const [address, setAddress] = useState(state.business?.address ?? "");
  const [whatsapp, setWhatsapp] = useState(state.business?.whatsapp_number ?? state.phone);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const result = await send<DistributorSetupState>("POST", "/api/distributor/setup", {
      name,
      address,
      whatsapp_number: whatsapp,
    });
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setProblem(t(FIELD_ERRORS[result.field ?? ""] ?? "Could not save. Please try again."));
  }

  return (
    <Card as="form" onSubmit={submit} className="space-y-4 p-5">
      <Field label={t("Business name")}>
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required autoFocus />
      </Field>
      <Field label={t("Address")} hint={t("Shops see it in the list to choose from.")}>
        <textarea
          className={`${inputClass} min-h-20 py-2.5`}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          maxLength={300}
          required
        />
      </Field>
      <Field label={t("WhatsApp number")} hint={t("With country code, e.g. +919876543210")}>
        <input className={inputClass} type="tel" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} required />
      </Field>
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

/** Screen 2, Shops: the shops asking for this distributor first, then "Add a shop". */
function ShopsStep() {
  const t = useT();
  const list = useResource<ShopList>("/api/distributor/shops");
  if (list.error && !list.data) return <LoadError onRetry={list.reload} />;
  if (!list.data) return <Skeleton className="h-64" />;
  return (
    <div className="space-y-6">
      {asking(list.data).length > 0 && (
        <section>
          <h2 className="mb-2 text-[15px] font-bold">{t("Asking to order from you")}</h2>
          <AskingShops shops={asking(list.data)} onAnswered={(next) => list.setData(next)} />
        </section>
      )}
      <section>
        <h2 className="text-[15px] font-bold">{t("Add the shops you supply")}</h2>
        <p className="mb-3 text-sm text-ink-2">
          {t("Each gets a request to accept. A shop not with us yet sees it when it signs up. Nothing is sent to the number.")}
        </p>
        <Card className="p-5">
          <AddShopForm onAdded={(next) => list.setData(next)} />
        </Card>
      </section>
      {(list.data.invites.length > 0 || list.data.shops.some((shop) => shop.requested_by === "distributor")) && (
        <section>
          <h2 className="mb-2 text-[15px] font-bold">{t("Invited")}</h2>
          <Card className="overflow-hidden">
            <InvitedShops list={list.data} />
          </Card>
        </section>
      )}
    </div>
  );
}

/**
 * The distributor's first-time setup (Plan 04, step 6). Screen 1 makes the
 * business; screen 2 answers and adds shops; screen 3 fills the catalogue
 * from the shared list, since with an empty catalogue no spoken line can
 * reach it. Finishing opens the dashboard.
 */
export function DistributorSetup() {
  const t = useT();
  const setup = useResource<DistributorSetupState>("/api/distributor/setup");
  const [step, setStep] = useState<1 | 2 | 3 | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [added, setAdded] = useState<number | null>(null);
  const state = setup.data;

  async function finish() {
    setFinishing(true);
    setProblem(null);
    const result = await send<{ next: string }>("POST", "/api/distributor/setup/done");
    if (result.ok) {
      window.location.assign(result.data.next);
      return;
    }
    setFinishing(false);
    setProblem(t("Could not save. Please try again."));
  }

  // Finished on another device: say so to this one's cookie, and go on.
  useEffect(() => {
    if (!state?.done) return;
    void send<{ next: string }>("POST", "/api/distributor/setup/done").then((result) => {
      window.location.assign(result.ok ? result.data.next : "/distributor/login");
    });
  }, [state?.done]);

  if (setup.error && !state) {
    return (
      <SetupFrame site="distributor" step={1} steps={STEPS} title={t("Your business")}>
        <LoadError onRetry={setup.reload} />
      </SetupFrame>
    );
  }
  if (!state || (state.done && step === null)) {
    return (
      <SetupFrame site="distributor" step={1} steps={STEPS} title={t("Your business")}>
        <Skeleton className="h-96" />
      </SetupFrame>
    );
  }

  const current = step ?? (state.business ? 2 : 1);
  const footer = (next: () => void, label: string, back: 1 | 2) => (
    <>
      {problem && (
        <p role="alert" className="mt-4 text-sm font-medium text-danger">
          {problem}
        </p>
      )}
      <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
        <Button size="lg" className="flex-1" disabled={finishing} onClick={next}>
          {label}
        </Button>
        <Button variant="secondary" size="lg" onClick={() => setStep(back)}>
          {t("Back")}
        </Button>
      </div>
    </>
  );

  if (current === 1) {
    return (
      <SetupFrame
        site="distributor"
        step={1}
        steps={STEPS}
        title={t("Your business")}
        subtitle={t("Shops see your name and address in the list to choose from.")}
      >
        <BusinessStep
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
      <SetupFrame site="distributor" step={2} steps={STEPS} title={t("Your shops")}>
        <ShopsStep />
        {footer(() => setStep(3), t("Next"), 1)}
      </SetupFrame>
    );
  }
  return (
    <SetupFrame
      site="distributor"
      step={3}
      steps={STEPS}
      title={t("Your catalogue")}
      subtitle={t("Tick what you stock. Shops find you, and their spoken orders reach you, only once you have items in stock.")}
    >
      {added !== null && (
        <p role="status" className="mb-4 text-sm font-semibold text-brand">
          {t("{n} items added. Set their prices on the Catalogue screen.", { n: added })}
        </p>
      )}
      <SharedCataloguePicker saveLabel={t("Add to my catalogue")} onAdded={setAdded} />
      {footer(() => void finish(), t("Done: open my dashboard"), 2)}
    </SetupFrame>
  );
}
