"use client";

import { useState, type FormEvent } from "react";
import { formatPhone } from "@/lib/auth/phone";
import type { ApiResult } from "@/lib/client/api";
import { send, useResource } from "@/lib/client/api";
import type { StoreLink, StoreLinks } from "@/lib/links/types";
import { useT } from "@/lib/i18n";
import { CheckIcon, ClockIcon, PlusIcon, StoreIcon, XIcon } from "./icons";
import { Button, Card, Field, LoadError, Pill, Skeleton, inputClass } from "./ui";

/**
 * The shop's distributors in every state, and the ways to add one (Plan 04,
 * step 5, screen 2): a distributor that asked for this shop comes first, then
 * the list to tick, then "Mera distributor yahan nahin hai". The store's
 * setup and its Shop screen both show it.
 */

const STATUS_TEXT: Record<"active" | "waiting" | "declined", string> = {
  active: "Linked",
  waiting: "Waiting for an answer",
  declined: "Declined",
};

function LinkPill({ link }: { link: StoreLink }) {
  const t = useT();
  if (link.status === "active") return <Pill tone="brand">{t(STATUS_TEXT.active)}</Pill>;
  if (link.status === "declined") return <Pill tone="danger">{t(STATUS_TEXT.declined)}</Pill>;
  return <Pill tone="info">{t(STATUS_TEXT.waiting)}</Pill>;
}

const REQUEST_ERRORS: Record<string, string> = {
  name: "Enter the name.",
  phone: "Enter a 10-digit mobile number.",
  address: "The address is too long.",
  not_a_distributor: "This number is a shop's, not a distributor's.",
};

/** "Mera distributor yahan nahin hai": noted for the team, nothing sent to that number (decision 8). */
function NameDistributor({ onSaved }: { onSaved: (next: StoreLinks & { linked: boolean }, name: string) => void }) {
  const t = useT();
  const [form, setForm] = useState({ name: "", address: "", phone: "" });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const result = await send<StoreLinks & { linked: boolean }>("POST", "/api/store/links/requests", form);
    setBusy(false);
    if (result.ok) {
      setForm({ name: "", address: "", phone: "" });
      onSaved(result.data, form.name.trim());
    } else setProblem(t(REQUEST_ERRORS[result.field ?? result.error] ?? "Something went wrong. Try again."));
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm text-ink-2">
        {t("Give us its name and number. Nothing is sent to that number: our team notes it, and when it joins, your request reaches it.")}
      </p>
      <Field label={t("Distributor's name")}>
        <input className={inputClass} value={form.name} onChange={(e) => set("name")(e.target.value)} maxLength={80} required />
      </Field>
      <Field label={t("Address")} hint={t("Optional")}>
        <input className={inputClass} value={form.address} onChange={(e) => set("address")(e.target.value)} maxLength={300} />
      </Field>
      <Field label={t("Mobile number")}>
        <input
          className={inputClass}
          type="tel"
          inputMode="tel"
          placeholder="98765 43210"
          value={form.phone}
          onChange={(e) => set("phone")(e.target.value)}
          required
        />
      </Field>
      {problem && (
        <p role="alert" className="text-sm font-medium text-danger">
          {problem}
        </p>
      )}
      <Button type="submit" variant="secondary" disabled={busy}>
        {t("Tell us")}
      </Button>
    </form>
  );
}

export function StoreLinksPanel({
  demo = false,
  onChange,
}: {
  /** The shared demo shop: links are shown, not changed. */
  demo?: boolean;
  /** Called with every new state, so the page around it can follow. */
  onChange?: (links: StoreLinks) => void;
}) {
  const t = useT();
  const links = useResource<StoreLinks>("/api/store/links");
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const [noted, setNoted] = useState<{ linked: boolean; name: string } | null>(null);

  function took(result: ApiResult<StoreLinks>) {
    setBusy(null);
    if (result.ok) {
      links.setData(result.data);
      onChange?.(result.data);
    } else setProblem(t("Something went wrong. Try again."));
  }

  async function ask(distributorId: string) {
    setBusy(distributorId);
    setProblem(null);
    took(await send<StoreLinks>("POST", "/api/store/links", { distributor_id: distributorId }));
  }

  async function answer(distributorId: string, yes: boolean) {
    setBusy(distributorId);
    setProblem(null);
    took(await send<StoreLinks>("PATCH", `/api/store/links/${distributorId}`, { action: yes ? "accept" : "decline" }));
  }

  if (links.error && !links.data) return <LoadError onRetry={links.reload} />;
  if (!links.data) return <Skeleton className="h-56" />;
  const { links: mine, available, requests } = links.data;
  const invitations = mine.filter((link) => link.status === "pending" && link.requested_by === "distributor");
  const others = mine.filter((link) => !invitations.includes(link));

  return (
    <div className="space-y-5">
      {invitations.map((link) => (
        <Card key={link.distributor_id} className="border-brand/40 bg-brand-soft/50 p-4">
          <p className="text-[17px] font-semibold">{t("{name} says they supply you.", { name: link.name })}</p>
          {link.address && <p className="text-sm text-ink-2">{link.address}</p>}
          {!demo && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button disabled={busy !== null} onClick={() => void answer(link.distributor_id, true)}>
                <CheckIcon size={18} />
                {t("Yes, they do")}
              </Button>
              <Button variant="secondary" disabled={busy !== null} onClick={() => void answer(link.distributor_id, false)}>
                {t("No")}
              </Button>
            </div>
          )}
        </Card>
      ))}

      {others.length > 0 && (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
          {others.map((link) => (
            <li key={link.distributor_id} className="flex items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{link.name}</span>
                <span className="block truncate text-sm text-ink-3">
                  {link.status === "active" && link.whatsapp_number
                    ? `${t("WhatsApp")} ${link.whatsapp_number}`
                    : (link.address ?? "")}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1.5">
                <LinkPill link={link} />
                {link.status === "declined" && !demo && (
                  <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void ask(link.distributor_id)}>
                    {t("Ask again")}
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {demo ? (
        <p className="text-sm text-ink-3">{t("Sign in to add a distributor.")}</p>
      ) : (
        <>
          <div>
            <h3 className="text-[15px] font-bold">{t("Tick the distributors you buy from.")}</h3>
            <p className="text-sm text-ink-2">{t("Each one gets a request. You can order from it once it says yes.")}</p>
            {available.length === 0 ? (
              <p className="mt-3 text-sm text-ink-3">{t("No other distributors are with us yet.")}</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {available.map((distributor) => (
                  <li key={distributor.id}>
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void ask(distributor.id)}
                      className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-2 text-left transition-colors hover:border-brand hover:bg-brand-soft/40 disabled:opacity-60"
                    >
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 border-line-strong text-brand">
                        {busy === distributor.id && <ClockIcon size={14} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{distributor.name}</span>
                        {distributor.address && <span className="block truncate text-sm text-ink-3">{distributor.address}</span>}
                      </span>
                      <StoreIcon size={18} className="shrink-0 text-ink-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-dashed border-line-strong p-4">
            {naming ? (
              <>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-[15px] font-bold">{t("My distributor is not here")}</h3>
                  <button
                    type="button"
                    aria-label={t("Close")}
                    onClick={() => setNaming(false)}
                    className="grid h-9 w-9 place-items-center rounded-lg text-ink-3 hover:bg-line/60"
                  >
                    <XIcon size={16} />
                  </button>
                </div>
                <NameDistributor
                  onSaved={(next, name) => {
                    links.setData(next);
                    onChange?.(next);
                    setNaming(false);
                    setNoted({ linked: next.linked, name });
                  }}
                />
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setNaming(true);
                  setNoted(null);
                }}
                className="flex items-center gap-2 text-[15px] font-semibold text-brand"
              >
                <PlusIcon size={18} />
                {t("My distributor is not here")}
              </button>
            )}
            {noted && (
              <p role="status" className="mt-3 text-sm font-semibold text-brand">
                {noted.linked ? t("{name} is already with us: your request has gone to them.", { name: noted.name }) : t("We have noted it.")}
              </p>
            )}
            {requests.length > 0 && (
              <ul className="mt-3 space-y-1.5 border-t border-line pt-3">
                {requests.map((request) => (
                  <li key={request.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate">
                      <span className="font-medium">{request.name}</span>
                      <span className="text-ink-3"> · {formatPhone(request.phone)}</span>
                    </span>
                    <Pill tone={request.status === "joined" ? "brand" : "neutral"}>
                      {t(request.status === "joined" ? "Joined: request sent" : "Noted")}
                    </Pill>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}

      {problem && (
        <p role="alert" className="text-sm font-medium text-danger">
          {problem}
        </p>
      )}
    </div>
  );
}
