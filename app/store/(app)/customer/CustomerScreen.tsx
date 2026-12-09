"use client";

import Link from "next/link";
import { useState } from "react";
import { useAssistant } from "@/components/Assistant";
import { MicIcon, PersonIcon, StopIcon } from "@/components/icons";
import { Button, Card, EmptyState, LoadError, Pill, SectionTitle, Skeleton, inputClass } from "@/components/ui";
import { send, useResource } from "@/lib/client/api";
import { amountText, exactRupees, timeOfDay } from "@/lib/client/format";
import { useOnOrdersChanged } from "@/lib/client/statusWatch";
import { useT } from "@/lib/i18n";
import { toLatin } from "@/lib/i18n/latin";
import type { Bill, BillLine } from "@/lib/stock/bills";

/**
 * The customer at the counter. Items are added by voice only; this shows the
 * bill large enough for both to read, in its own colour, so it is never taken
 * for the order to the agencies.
 */

const STATE = {
  available: { label: "Available", tone: "brand" },
  less: { label: "Less than asked", tone: "warn" },
  finished: { label: "Finished", tone: "danger" },
} as const;

function OpenLine({ line }: { line: BillLine }) {
  const t = useT();
  const state = STATE[line.state];
  return (
    <li className="flex items-start justify-between gap-4 border-b border-info/15 px-5 py-4 last:border-b-0">
      <div className="min-w-0">
        <p className={`text-2xl font-bold leading-snug ${line.state === "finished" ? "text-ink-3 line-through" : ""}`}>
          {toLatin(line.label)}
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-lg text-ink-2">
          {line.state === "less"
            ? t("{n} of {asked} {unit}", { n: amountText(line.quantity), asked: amountText(line.asked), unit: line.unit })
            : `${amountText(line.asked)} ${line.unit}`}
          {line.quantity > 0 && (
            <span>× {line.selling_price === null ? t("price not known") : exactRupees(line.selling_price)}</span>
          )}
          <Pill tone={state.tone}>{line.shop_item_id === null ? t("Not in your stock") : t(state.label)}</Pill>
        </p>
        {line.similar && (
          <p className="mt-1.5 text-lg font-medium text-info">
            {t("Instead: {name}", { name: line.similar.label })}
            {line.similar.selling_price !== null && ` · ${exactRupees(line.similar.selling_price)}`}
          </p>
        )}
        {line.state !== "available" && line.shop_item_id !== null && (
          <Link href="/store/stock" className="mt-1 inline-block text-[15px] font-semibold text-info underline underline-offset-2">
            {t("There are more? Count it again")}
          </Link>
        )}
      </div>
      <p className="shrink-0 text-2xl font-bold tabular-nums">{line.quantity > 0 ? exactRupees(line.total) : "—"}</p>
    </li>
  );
}

/** A closed bill: goods brought back, or the whole bill cancelled. */
function ClosedBill({ bill, onChanged }: { bill: Bill; onChanged: () => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [back, setBack] = useState<{ line: string; quantity: string; good: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save(method: "POST" | "DELETE", body?: unknown) {
    setBusy(true);
    const result = await send(method, `/api/store/bills/${bill.id}`, body);
    setBusy(false);
    setFailed(!result.ok);
    if (!result.ok) return;
    setBack(null);
    setAsking(false);
    onChanged();
  }

  return (
    <li className="border-b border-line last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-surface-2"
      >
        <span className="min-w-0">
          <span className="block font-medium">{bill.closed_at && timeOfDay(bill.closed_at)}</span>
          <span className="block truncate text-sm text-ink-3">
            {bill.lines.filter((line) => line.quantity > 0).map((line) => line.label).join(", ")}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {bill.status === "cancelled" ? (
            <Pill tone="danger">{t("Cancelled")}</Pill>
          ) : (
            <Pill>{t(bill.payment_method === "online" ? "Online" : "Cash")}</Pill>
          )}
          <span className={`font-semibold tabular-nums ${bill.status === "cancelled" ? "text-ink-3 line-through" : ""}`}>
            {exactRupees(bill.total)}
          </span>
        </span>
      </button>
      {open && (
        <div className="space-y-2 bg-surface-2 px-4 py-3">
          {bill.lines
            .filter((line) => line.quantity > 0)
            .map((line) => (
              <div key={line.id} className="text-[15px]">
                <div className="flex items-center justify-between gap-3">
                  <span className="min-w-0">
                    {line.label} · {amountText(line.quantity)} {line.unit}
                    {line.returned > 0 && (
                      <span className="text-danger"> · {t("{n} returned", { n: amountText(line.returned) })}</span>
                    )}
                  </span>
                  {bill.status === "closed" && line.quantity > line.returned && back?.line !== line.id && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setBack({ line: line.id, quantity: String(line.quantity - line.returned), good: true })}
                    >
                      {t("Returned")}
                    </Button>
                  )}
                </div>
                {back?.line === line.id && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <input
                      className={`${inputClass} max-w-20`}
                      inputMode="decimal"
                      aria-label={t("How many came back")}
                      value={back.quantity}
                      onChange={(event) => setBack({ ...back, quantity: event.target.value.replace(/[^\d.]/g, "") })}
                    />
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="h-5 w-5 accent-brand"
                        checked={back.good}
                        onChange={(event) => setBack({ ...back, good: event.target.checked })}
                      />
                      {t("It can be sold again")}
                    </label>
                    <Button
                      size="sm"
                      disabled={busy || !(Number(back.quantity) > 0)}
                      onClick={() => save("POST", { line_id: line.id, quantity: Number(back.quantity), good: back.good })}
                    >
                      {t("Save")}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setBack(null)}>
                      {t("Cancel")}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          {bill.status === "closed" &&
            (asking ? (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[15px] font-semibold text-danger">{t("Cancel this bill? Its goods go back into your stock.")}</span>
                <Button size="sm" variant="danger" className="border border-danger/40" disabled={busy} onClick={() => save("DELETE")}>
                  {t("Yes, cancel it")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
                  {t("No")}
                </Button>
              </div>
            ) : (
              <Button size="sm" variant="danger" onClick={() => setAsking(true)}>
                {t("Cancel this bill")}
              </Button>
            ))}
          {failed && <p className="text-sm font-medium text-danger">{t("That could not be saved. Check it and try again.")}</p>}
        </div>
      )}
    </li>
  );
}

export function CustomerScreen() {
  const t = useT();
  const assistant = useAssistant();
  const resource = useResource<{ open: Bill | null; bills: Bill[] }>("/api/store/bills");
  useOnOrdersChanged(resource.reload);
  const bill = resource.data?.open ?? null;

  return (
    <div className="mx-auto max-w-3xl">
      <section className="overflow-hidden rounded-3xl border-2 border-info bg-surface shadow-card">
        <header className="flex items-center gap-3 bg-info px-5 py-4 text-surface">
          <PersonIcon size={28} />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold">{t("Customer's bill")}</h1>
            <p className="text-sm opacity-90">{t("This is not the order to your agencies.")}</p>
          </div>
          <button
            type="button"
            disabled={assistant.voiceOff}
            onClick={assistant.toggle}
            aria-pressed={assistant.listening}
            aria-label={assistant.listening ? t("Stop the mic") : t("Start the mic")}
            className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-surface text-info disabled:opacity-50"
          >
            {assistant.listening ? <StopIcon size={24} /> : <MicIcon size={28} strokeWidth={2} />}
          </button>
        </header>
        {resource.error && !resource.data ? (
          <div className="p-5">
            <LoadError onRetry={resource.reload} />
          </div>
        ) : !resource.data ? (
          <div className="p-5">
            <Skeleton className="h-32" />
          </div>
        ) : !bill || bill.lines.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-2xl font-bold">{bill ? t("Say what the customer wants") : t("No customer right now")}</p>
            <p className="mt-2 text-lg text-ink-2">
              {t("Press the mic and speak, for example:")}{" "}
              <span className="font-semibold">“2 kilo cheeni, ek Tata namak, ek Amul butter”</span>
            </p>
            {assistant.voiceOff && (
              <p role="status" className="mx-auto mt-5 max-w-md rounded-xl bg-warn-soft px-4 py-3 text-[15px] text-warn">
                {t("Customer bills work by voice only, and voice is off on this server. It needs SARVAM_API_KEY and ANTHROPIC_API_KEY.")}
              </p>
            )}
          </div>
        ) : (
          <>
            {/* Above the items, where the reply panel never covers it. */}
            <div className="flex items-baseline justify-between gap-4 bg-info-soft px-5 py-5 text-info">
              <span className="text-2xl font-bold">{t("Total")}</span>
              <span className="text-[44px] font-bold leading-none tabular-nums">{exactRupees(bill.total)}</span>
            </div>
            <ul>
              {bill.lines.map((line) => (
                <OpenLine key={line.id} line={line} />
              ))}
            </ul>
            <p className="px-5 py-3 text-[15px] text-ink-2">{t("When the customer pays, say whether it was cash or online.")}</p>
          </>
        )}
      </section>

      <section className="mt-8 pb-20">
        <SectionTitle>{t("Today's bills")}</SectionTitle>
        <Card className="overflow-hidden">
          {(resource.data?.bills ?? []).length === 0 ? (
            <EmptyState icon={<PersonIcon size={26} />} title={t("No bills yet today")} />
          ) : (
            <ul>
              {resource.data!.bills.map((one) => (
                <ClosedBill key={one.id} bill={one} onChanged={resource.reload} />
              ))}
            </ul>
          )}
        </Card>
      </section>
    </div>
  );
}
