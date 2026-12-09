"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarIcon, CheckIcon, XIcon } from "@/components/icons";
import { Button, Card, EmptyState, IconButton, LoadError, PageHeader, Pill, Skeleton, inputClass } from "@/components/ui";
import { send, useResource } from "@/lib/client/api";
import { amountText, exactRupees, monthText, rupees } from "@/lib/client/format";
import { useOnOrdersChanged } from "@/lib/client/statusWatch";
import type { Reason } from "@/lib/drafts/compute";
import type { Choice, MonthlyDraft, MonthlyLine } from "@/lib/drafts/store";
import { useT, type Translate } from "@/lib/i18n";

type Answer = { drafts: MonthlyDraft[]; choose?: string[]; added?: number };

/** A day of the week by its number, 0 being Sunday, in the screen's language. */
const weekday = (day: number, lang: Translate["lang"]) =>
  // 4 January 2026 was a Sunday.
  new Intl.DateTimeFormat({ hinglish: "en-IN", en: "en-IN", gu: "gu-IN" }[lang], { weekday: "long" }).format(
    new Date(2026, 0, 4 + day),
  );

const reasonText = (reason: Reason, t: Translate) => t(reason.text, reason.values);

function LineItem({
  line,
  draft,
  busy,
  onQuantity,
  onSelected,
  onFresh,
}: {
  line: MonthlyLine;
  draft: MonthlyDraft;
  busy: boolean;
  onQuantity: (quantity: number) => void;
  onSelected: (selected: boolean) => void;
  onFresh: () => void;
}) {
  const t = useT();
  const [typed, setTyped] = useState<string | null>(null);
  const ready = draft.status === "ready";
  const commit = () => {
    const value = Number(typed);
    if (typed !== null && value > 0 && value !== line.quantity) onQuantity(value);
    setTyped(null);
  };
  return (
    <li className={`border-b border-line px-4 py-3.5 last:border-b-0 lg:px-5 ${line.selected ? "" : "opacity-70"}`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-snug">{line.label}</p>
          <p className="text-sm text-ink-2">
            {t("Last month {last} · suggested {suggested} {unit}", {
              last: amountText(line.last_quantity),
              suggested: amountText(line.suggested),
              unit: line.unit,
            })}
          </p>
          {line.reasons.map((reason) => (
            <p key={reason.text} className="text-sm text-ink-3">
              {reasonText(reason, t)}
            </p>
          ))}
          {!line.in_stock && (
            <p className="mt-1">
              <Pill tone="warn">{t("Out of stock at {name}: you will be asked what to do", { name: draft.distributor.name })}</Pill>
            </p>
          )}
        </div>
        {line.selected ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <input
              className={`${inputClass} max-w-20 text-right tabular-nums`}
              inputMode="decimal"
              aria-label={t("Quantity of {name}", { name: line.label })}
              disabled={!ready || busy}
              value={typed ?? String(line.quantity)}
              onChange={(event) => setTyped(event.target.value.replace(/[^\d.]/g, ""))}
              onBlur={commit}
              onKeyDown={(event) => event.key === "Enter" && commit()}
            />
            <span className="w-14 text-sm text-ink-2">{line.unit}</span>
            {ready && (
              <IconButton label={t("Remove {name}", { name: line.label })} disabled={busy} onClick={() => onSelected(false)}>
                <XIcon size={18} />
              </IconButton>
            )}
          </div>
        ) : (
          ready && (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => onSelected(true)}>
              {t("Add")}
            </Button>
          )
        )}
      </div>
      {line.selected && (
        <p className="mt-1 text-right text-sm tabular-nums text-ink-3">
          {line.total === null ? t("price not known") : exactRupees(line.total)}
        </p>
      )}
      {draft.status === "approved" && line.selected && line.per_order !== null && (
        <div className="mt-2">
          {line.on_order ? (
            <Pill tone="brand">{t("On the current order")}</Pill>
          ) : (
            <Button size="sm" variant="secondary" disabled={busy} onClick={onFresh}>
              {t("Order {n} {unit} again", { n: amountText(line.per_order), unit: line.unit })}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

function DraftCard({ draft, onAnswer }: { draft: MonthlyDraft; onAnswer: (drafts: MonthlyDraft[]) => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // Items already on the order: which of the two quantities to keep.
  const [choose, setChoose] = useState<string[]>([]);
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const wanted = draft.lines.filter((line) => line.selected);
  const others = draft.lines.filter((line) => !line.selected);
  const path = `/api/store/monthly/${draft.id}`;

  async function save(method: "PATCH" | "POST", body: unknown) {
    setBusy(true);
    const result = await send<Answer>(method, path, body);
    setBusy(false);
    setFailed(!result.ok);
    if (!result.ok) return;
    setChoose(result.data.choose ?? []);
    onAnswer(result.data.drafts);
  }

  const items = (lines: MonthlyLine[]) => (
    <ul>
      {lines.map((line) => (
        <LineItem
          key={line.id}
          line={line}
          draft={draft}
          busy={busy}
          onQuantity={(quantity) => save("PATCH", { line_id: line.id, quantity })}
          onSelected={(selected) => save("PATCH", { line_id: line.id, selected })}
          onFresh={() => save("POST", { action: "fresh", line_id: line.id })}
        />
      ))}
    </ul>
  );

  return (
    <Card as="section" className="overflow-hidden">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line bg-surface-2 px-4 py-4 lg:px-5">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">{draft.distributor.name}</h2>
          <p className="text-sm text-ink-2">
            {t("{n} items", { n: wanted.length })} · {t("about {amount}", { amount: rupees(draft.total) })}
            {draft.pattern.weekdays.length > 0 &&
              ` · ${t("you usually order on {days}", {
                days: draft.pattern.weekdays.map((day) => weekday(day, t.lang)).join(", "),
              })}`}
          </p>
        </div>
        {draft.status === "ready" ? (
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => save("POST", { action: "skip" })}>
            {t("Skip this draft")}
          </Button>
        ) : draft.status === "approved" ? (
          <Pill tone="brand">{t("Approved")}</Pill>
        ) : (
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => save("POST", { action: "unskip" })}>
            {t("Skipped. Bring it back")}
          </Button>
        )}
      </header>
      {draft.status !== "skipped" && (
        <>
          {items(wanted)}
          {others.length > 0 && (
            <details className="border-t border-line">
              <summary className="cursor-pointer px-4 py-3 text-[15px] font-semibold text-ink-2 lg:px-5">
                {t("Not included ({n})", { n: others.length })}
              </summary>
              {items(others)}
            </details>
          )}
        </>
      )}
      {failed && (
        <p role="alert" className="px-4 py-2 text-sm font-medium text-danger lg:px-5">
          {t("That could not be saved. Check it and try again.")}
        </p>
      )}
      {draft.status === "ready" && (
        <footer className="border-t border-line bg-surface-2 px-4 py-4 lg:px-5">
          {choose.length > 0 && (
            <div className="mb-4 space-y-3 rounded-xl border border-warn-line bg-warn-soft p-3.5">
              <p className="font-semibold text-warn">{t("Already on your current order. Which quantity?")}</p>
              {draft.lines
                .filter((line) => choose.includes(line.id) && line.on_order)
                .map((line) => (
                  <div key={line.id}>
                    <p className="text-[15px] font-medium">{line.label}</p>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {(["order", "draft"] as const).map((choice) => (
                        <Button
                          key={choice}
                          size="sm"
                          variant={choices[line.id] === choice ? "primary" : "secondary"}
                          aria-pressed={choices[line.id] === choice}
                          onClick={() => setChoices((current) => ({ ...current, [line.id]: choice }))}
                        >
                          {choice === "order"
                            ? t("Keep {n} {unit} (order)", {
                                n: line.on_order?.quantity ?? "?",
                                unit: line.on_order?.unit ?? line.unit,
                              })
                            : t("Change to {n} {unit} (draft)", {
                                n: line.per_order ? Math.min(line.per_order, line.quantity) : line.quantity,
                                unit: line.unit,
                              })}
                        </Button>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          )}
          <Button
            className="w-full sm:w-auto"
            disabled={busy || wanted.length === 0 || choose.some((id) => !choices[id])}
            onClick={() => save("POST", { action: "approve", choices })}
          >
            <CheckIcon size={18} />
            {t("Approve: move to the current order")}
          </Button>
          <p className="mt-2 text-sm text-ink-3">{t("Nothing is sent to the agency until you send the order yourself.")}</p>
        </footer>
      )}
      {draft.status === "approved" && (
        <footer className="border-t border-line px-4 py-3 text-[15px] lg:px-5">
          {t("The items are on your current order.")}{" "}
          <Link href="/store" className="font-semibold text-brand hover:underline">
            {t("Check and send")}
          </Link>
        </footer>
      )}
    </Card>
  );
}

export function MonthlyScreen() {
  const t = useT();
  const resource = useResource<{ drafts: MonthlyDraft[] }>("/api/store/monthly");
  useOnOrdersChanged(resource.reload);
  const drafts = resource.data?.drafts ?? [];
  const ready = drafts.some((draft) => draft.status === "ready");
  return (
    <>
      <PageHeader
        title={
          drafts.length === 0
            ? t("Monthly draft")
            : ready
              ? t("Your {month} draft is ready.", { month: monthText(drafts[0].month, t.lang) })
              : t("{month} draft", { month: monthText(drafts[0].month, t.lang) })
        }
        subtitle={t("What you will probably need, from what you bought and sold before.")}
      />
      {resource.error && !resource.data ? (
        <LoadError onRetry={resource.reload} />
      ) : !resource.data ? (
        <Skeleton className="h-64" />
      ) : drafts.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CalendarIcon size={26} />}
            title={t("No draft this month")}
            body={t("A draft is made from your past orders, once there are some.")}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 xl:items-start">
          {drafts.map((draft) => (
            <DraftCard key={draft.id} draft={draft} onAnswer={(next) => resource.setData({ drafts: next })} />
          ))}
        </div>
      )}
    </>
  );
}
