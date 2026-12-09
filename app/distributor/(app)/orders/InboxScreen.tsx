"use client";

import { useState } from "react";
import { ArrowLeftIcon, CheckIcon, InboxIcon, PrinterIcon, TruckIcon, XIcon } from "@/components/icons";
import { DELIVERY_REASON_LABEL, OrderTimeline, StepPills } from "@/components/OrderProgress";
import {
  Button,
  Card,
  EmptyState,
  LoadError,
  PageHeader,
  Pill,
  Skeleton,
  StatusPill,
  detailPanelClass,
  inputClass,
} from "@/components/ui";
import { send, useAutoReload, useResource } from "@/lib/client/api";
import { dayText, exactRupees, localDay, rupees, whenText } from "@/lib/client/format";
import { useQuery } from "@/lib/client/query";
import { actionsFor, type OrderAction } from "@/lib/distributor/status";
import type { InboxLine, InboxOrder, InboxOrderDetail, InboxStatus } from "@/lib/distributor/types";
import { useT } from "@/lib/i18n";
import { priceOf } from "@/lib/orders/compute";
import { needsCheck } from "@/lib/orders/steps";

type Filter = "new" | "progress" | "problems" | "delivered" | "declined" | "all";
const FILTERS: { key: Filter; label: string; has: (order: InboxOrder) => boolean }[] = [
  { key: "new", label: "New", has: (order) => order.status === "sent" },
  { key: "progress", label: "In progress", has: (order) => order.status === "accepted" || order.status === "dispatched" },
  { key: "problems", label: "Problems reported", has: (order) => order.problem_status === "open" },
  { key: "delivered", label: "Delivered", has: (order) => order.status === "delivered" },
  { key: "declined", label: "Declined", has: (order) => order.status === "declined" },
  { key: "all", label: "All", has: () => true },
];

const ACTION_LABEL: Record<OrderAction, string> = {
  accept: "Accept order",
  decline: "Decline",
  dispatch: "Mark dispatched",
  deliver: "Mark delivered",
};

const NEXT_STEP: Record<InboxStatus, string> = {
  sent: "Waiting for you to accept or decline.",
  accepted: "Accepted. Mark it dispatched when it leaves.",
  dispatched: "On its way. Mark it delivered when it reaches the shop.",
  delivered: "Delivered.",
  declined: "Declined.",
};

type Given = { kind: "full" } | { kind: "less"; quantity: string } | { kind: "none" };

const SUPPLY: { kind: Given["kind"]; label: string; on: string }[] = [
  { kind: "full", label: "Full", on: "bg-brand-soft text-brand-strong" },
  { kind: "less", label: "Less", on: "bg-warn-soft text-warn" },
  { kind: "none", label: "Not available", on: "bg-danger-soft text-danger" },
];

/** Full, less or not available, for one item of an order waiting to be accepted. */
function SupplyChoice({ line, choice, onChange }: { line: InboxLine; choice: Given; onChange: (next: Given) => void }) {
  const t = useT();
  return (
    <div className="no-print col-span-full flex flex-wrap items-center gap-2 pl-10">
      <div
        role="group"
        aria-label={t("How much of {item} you can supply", { item: line.label })}
        className="inline-flex gap-1 rounded-xl border border-line p-1"
      >
        {SUPPLY.map((option) => (
          <button
            key={option.kind}
            type="button"
            aria-pressed={choice.kind === option.kind}
            onClick={() => onChange(option.kind === "less" ? { kind: "less", quantity: "" } : { kind: option.kind })}
            className={`min-h-9 rounded-lg px-3 text-sm font-semibold transition-colors ${
              choice.kind === option.kind ? option.on : "text-ink-2 hover:bg-line/50"
            }`}
          >
            {t(option.label)}
          </button>
        ))}
      </div>
      {choice.kind === "less" && (
        <label className="flex items-center gap-2 text-sm text-ink-2">
          <input
            className={`${inputClass} max-w-24`}
            inputMode="decimal"
            autoFocus
            value={choice.quantity}
            onChange={(event) => onChange({ kind: "less", quantity: event.target.value.replace(/[^\d.]/g, "") })}
            aria-label={t("Quantity you can supply")}
          />
          {t("of {n} {unit}", { n: line.quantity ?? 0, unit: line.unit })}
        </label>
      )}
    </div>
  );
}

/** The day the goods will arrive: today, tomorrow or another, never one gone by. */
function DayChoice({ value, onChange }: { value: string; onChange: (day: string) => void }) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {[
        { label: t("Today"), day: localDay() },
        { label: t("Tomorrow"), day: localDay(1) },
      ].map(({ label, day }) => (
        <Button
          key={day}
          variant="secondary"
          size="sm"
          aria-pressed={value === day}
          className={value === day ? "border-brand bg-brand-soft text-brand-strong" : ""}
          onClick={() => onChange(day)}
        >
          {label}
        </Button>
      ))}
      <input
        type="date"
        aria-label={t("Another date")}
        className={`${inputClass} max-w-44`}
        min={localDay()}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

const choiceFor = (line: InboxLine, choices: Record<number, Given>): Given => choices[line.line_index] ?? { kind: "full" };
const suppliedOf = (line: InboxLine, choice: Given): number =>
  choice.kind === "full" ? (line.quantity ?? 0) : choice.kind === "none" ? 0 : Number(choice.quantity);

function OrderPanel({
  id,
  onClose,
  onChanged,
}: {
  id: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useT();
  const detail = useResource<{ order: InboxOrderDetail }>(`/api/distributor/orders/${id}`);
  const [note, setNote] = useState("");
  const [choices, setChoices] = useState<Record<number, Given>>({});
  const [day, setDay] = useState("");
  const [newDay, setNewDay] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // Items just marked "Not available": offered to be marked out of stock in the catalogue too.
  const [finished, setFinished] = useState<InboxLine[]>([]);
  const order = detail.data?.order;
  const accepting = order?.status === "sent";

  async function post(path: string, body: unknown, done: () => void) {
    setBusy(true);
    setFailed(null);
    const result = await send<{ order: InboxOrderDetail }>("POST", `/api/distributor/orders/${id}/${path}`, body);
    setBusy(false);
    if (result.ok) {
      detail.setData(result.data);
      done();
      onChanged();
    } else if (result.status === 409) {
      setFailed(t("This order has already moved on. Showing the latest."));
      detail.reload();
      onChanged();
    } else if (result.field === "all_unavailable") {
      setFailed(t("Nothing on this order is available. Decline it instead."));
    } else if (result.field === "expected_date") {
      setFailed(t("Choose the delivery day first. It cannot be a day gone by."));
    } else if (result.field === "lines") {
      setFailed(t("Check the quantities: less than was ordered, and more than 0."));
    } else setFailed(t("Could not update the order. Please try again."));
  }

  function act(action: OrderAction) {
    if (!order) return;
    const body: Record<string, unknown> = { action, note: note.trim() === "" ? null : note };
    if (action === "accept") {
      const changed = order.lines.filter((line) => choiceFor(line, choices).kind !== "full");
      const wrong = changed.some((line) => {
        const choice = choiceFor(line, choices);
        const quantity = suppliedOf(line, choice);
        return choice.kind === "less" && (!(quantity > 0) || quantity >= (line.quantity ?? 0));
      });
      if (wrong) {
        setFailed(t("Check the quantities: less than was ordered, and more than 0."));
        return;
      }
      if (day === "") {
        setFailed(t("Choose the delivery day first. It cannot be a day gone by."));
        return;
      }
      body.expected_date = day;
      body.lines = changed.map((line) => ({
        line_index: line.line_index,
        accepted_quantity: suppliedOf(line, choiceFor(line, choices)),
      }));
    }
    const out = order.lines.filter(
      (line) => choiceFor(line, choices).kind === "none" && line.catalogue_item_id && line.in_stock,
    );
    void post("status", body, () => {
      setNote("");
      if (action === "accept") setFinished(out);
    });
  }

  async function markFinished() {
    setBusy(true);
    const results = await Promise.all(
      finished.map((line) => send("PATCH", `/api/distributor/catalogue/${line.catalogue_item_id}`, { in_stock: false })),
    );
    setBusy(false);
    if (results.every((result) => result.ok)) setFinished([]);
    else setFailed(t("Could not update the order. Please try again."));
  }

  const actions = order ? actionsFor(order.status) : [];
  const unmatched = order?.lines.filter((line) => !line.matched).length ?? 0;
  const amountOf = (line: InboxLine) =>
    accepting
      ? priceOf(suppliedOf(line, choiceFor(line, choices)) || 0, line.units_per, line.unit_price)
      : line.line_total;
  const total = accepting
    ? order.lines.reduce((sum, line) => sum + (amountOf(line) ?? 0), 0)
    : (order?.estimated_total ?? null);
  const reported = order?.lines.filter((line) => line.received_reason !== null) ?? [];
  const moving = order?.status === "accepted" || order?.status === "dispatched";

  return (
    <Card as="section" className="print-plain overflow-hidden">
      <div className="flex items-start gap-2 border-b border-line px-4 py-4 lg:px-6">
        <button
          type="button"
          onClick={onClose}
          aria-label={t("Back")}
          className="no-print -ml-1.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-2 hover:bg-line/60 lg:hidden"
        >
          <ArrowLeftIcon />
        </button>
        <div className="min-w-0 flex-1">
          {order ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold">{order.shop_name}</h2>
                <StatusPill status={order.status} audience="distributor" />
                <StepPills order={order} />
              </div>
              <p className="mt-0.5 text-sm text-ink-2">
                {t("Sent {when}", { when: whenText(order.sent_at, t.lang) })}
                {order.shop_phone && (
                  <>
                    {" · "}
                    <a href={`tel:${order.shop_phone}`} className="font-medium underline underline-offset-2">
                      {order.shop_phone}
                    </a>
                  </>
                )}
              </p>
              <p className="mt-1 text-sm text-ink-3">
                {needsCheck(order)
                  ? t("Delivered. Waiting for the shop to check what it received.")
                  : t(NEXT_STEP[order.status])}
              </p>
            </>
          ) : (
            <Skeleton className="h-14 w-60" />
          )}
        </div>
        {order && (
          <button
            type="button"
            onClick={() => window.print()}
            aria-label={t("Print this order")}
            title={t("Print this order")}
            className="no-print grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-3 hover:bg-line/60 hover:text-ink"
          >
            <PrinterIcon />
          </button>
        )}
      </div>

      {detail.error && !order ? (
        <div className="p-5">
          <LoadError onRetry={detail.reload} />
        </div>
      ) : !order ? (
        <div className="space-y-3 p-5">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      ) : (
        <>
          {order.status !== "sent" && order.status !== "declined" && (
            <div className="space-y-3 border-b border-line px-4 py-4 lg:px-6">
              <OrderTimeline order={order} />
              {order.expected_date && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[15px]">
                  <span>
                    {t("Delivery day:")} <b>{dayText(order.expected_date, t.lang)}</b>
                    {order.first_expected_date && order.first_expected_date !== order.expected_date && (
                      <span className="text-sm text-ink-3">
                        {" · "}
                        {t("first given: {day}", { day: dayText(order.first_expected_date, t.lang) })}
                      </span>
                    )}
                  </span>
                  {moving && newDay === null && (
                    <Button variant="secondary" size="sm" className="no-print" onClick={() => setNewDay(order.expected_date)}>
                      {t("Change the day")}
                    </Button>
                  )}
                  {moving && newDay !== null && (
                    <span className="no-print flex flex-wrap items-center gap-2">
                      <DayChoice value={newDay} onChange={setNewDay} />
                      <Button
                        size="sm"
                        disabled={busy || newDay === "" || newDay === order.expected_date}
                        onClick={() => post("delivery", { expected_date: newDay }, () => setNewDay(null))}
                      >
                        {t("Save and tell the shop")}
                      </Button>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {finished.length > 0 && (
            <div className="no-print border-b border-line bg-warn-soft px-4 py-3 lg:px-6">
              <p className="text-[15px] font-semibold text-warn">
                {t("Mark these out of stock in your catalogue too? {items}", {
                  items: finished.map((line) => line.label).join(", "),
                })}
              </p>
              <div className="mt-2 flex gap-2">
                <Button size="sm" disabled={busy} onClick={markFinished}>
                  {t("Yes, out of stock")}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setFinished([])}>
                  {t("No, only this order")}
                </Button>
              </div>
            </div>
          )}

          {reported.length > 0 && (
            <div className="border-b border-line bg-danger-soft px-4 py-4 lg:px-6">
              <p className="font-semibold text-danger">
                {order.problem_status === "open" ? t("The shop reported a problem") : t("Problem settled")}
              </p>
              <ul className="mt-2 space-y-1 text-[15px]">
                {reported.map((line) => (
                  <li key={line.line_index}>
                    <b>{line.label}</b>:{" "}
                    {t("{received} good of {accepted} {unit}", {
                      received: line.received_quantity ?? 0,
                      accepted: line.accepted_quantity ?? line.quantity ?? 0,
                      unit: line.unit,
                    })}
                    {" · "}
                    {t(DELIVERY_REASON_LABEL[line.received_reason!])}
                    {line.received_note ? ` · “${line.received_note}”` : ""}
                  </li>
                ))}
              </ul>
              {order.disputed_total > 0 && (
                <p className="mt-2 text-sm">
                  {t("Amount in question: {amount}", { amount: exactRupees(order.disputed_total) })}
                </p>
              )}
              {order.problem_reply && (
                <p className="mt-1 text-sm">
                  {t("Your reply:")} “{order.problem_reply}”
                </p>
              )}
              {order.problem_status === "open" && (
                <div className="no-print mt-3 flex flex-wrap items-center gap-2">
                  <Button size="sm" disabled={busy} onClick={() => post("delivery", { agree: true }, () => setReply(""))}>
                    <CheckIcon size={16} />
                    {t("Agree")}
                  </Button>
                  <input
                    className={`${inputClass} min-w-0 flex-1 basis-48`}
                    value={reply}
                    maxLength={300}
                    placeholder={t("Or reply to the shop")}
                    aria-label={t("Reply to the shop")}
                    onChange={(event) => setReply(event.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy || reply.trim() === ""}
                    onClick={() => post("delivery", { agree: false, reply }, () => setReply(""))}
                  >
                    {t("Reply")}
                  </Button>
                </div>
              )}
            </div>
          )}

          {order.distributor_note && (
            <p className="border-b border-line bg-surface-2 px-4 py-3 text-[15px] lg:px-6">
              <span className="font-semibold">{t("Your note to the shop:")}</span> {order.distributor_note}
            </p>
          )}

          <div className="@container">
            <div className="hidden grid-cols-[28px_minmax(0,1fr)_120px_90px_90px] gap-3 border-b border-line bg-surface-2 px-6 py-2.5 text-[13px] font-bold uppercase tracking-wider text-ink-3 @lg:grid">
              <span>#</span>
              <span>{t("Item")}</span>
              <span className="text-right">{t("Quantity")}</span>
              <span className="text-right">{t("Rate")}</span>
              <span className="text-right">{t("Amount")}</span>
            </div>
            <ol>
              {order.lines.map((line, index) => {
                const short = line.accepted_quantity !== null && line.accepted_quantity < (line.quantity ?? 0);
                const supplied = line.accepted_quantity ?? line.quantity;
                const amount = amountOf(line);
                const quantity = (
                  <>
                    <span className={`block font-semibold ${short ? "text-warn" : ""}`}>
                      {supplied === 0 ? t("Not available") : `${supplied ?? "?"} ${line.unit}`}
                    </span>
                    {short && (
                      <span className="block text-xs text-ink-3">{t("ordered {n}", { n: line.quantity ?? 0 })}</span>
                    )}
                  </>
                );
                return (
                  <li
                    key={line.line_index}
                    className="grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b border-line px-4 py-3 last:border-b-0 @lg:grid-cols-[28px_minmax(0,1fr)_120px_90px_90px] lg:px-6"
                  >
                    <span className="text-sm font-bold tabular-nums text-ink-3">{index + 1}</span>
                    <span className="min-w-0">
                      <span className="block font-medium leading-snug">{line.label}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-ink-3">
                        {line.matched ? (line.code ?? t("No code")) : <Pill tone="warn">{t("Not in catalogue")}</Pill>}
                        <span className="tabular-nums @lg:hidden">{quantity}</span>
                      </span>
                    </span>
                    <span className="hidden text-right tabular-nums @lg:block">
                      {quantity}
                      {!short && line.units !== null && line.units !== line.quantity && (
                        <span className="block text-xs text-ink-3">
                          = {line.units.toLocaleString("en-IN")} {line.sold_as}
                        </span>
                      )}
                    </span>
                    <span className="hidden text-right tabular-nums text-ink-2 @lg:block">
                      {line.unit_price === null ? "—" : exactRupees(line.unit_price)}
                      {!line.price_saved && <span className="block text-xs text-ink-3">{t("today’s price")}</span>}
                    </span>
                    <span className="text-right font-semibold tabular-nums">
                      {amount === null ? (
                        <span className="text-sm font-normal text-ink-3">{t("price not known")}</span>
                      ) : (
                        exactRupees(amount)
                      )}
                    </span>
                    {accepting && (
                      <SupplyChoice
                        line={line}
                        choice={choiceFor(line, choices)}
                        onChange={(next) => setChoices((current) => ({ ...current, [line.line_index]: next }))}
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="border-t border-line bg-surface-2 px-4 py-4 lg:px-6">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm text-ink-2">
                {t("{n} items · at your rates", { n: order.lines.length })}
                {unmatched > 0 && ` · ${t("{n} not in catalogue", { n: unmatched })}`}
                {order.prices_are_todays && ` · ${t("Item prices are today’s; the total is as it was sent.")}`}
              </p>
              <p className="text-2xl font-bold tabular-nums tracking-tight">{exactRupees(total)}</p>
            </div>

            {accepting && (
              <div className="no-print mt-4 space-y-4">
                <div>
                  <p className="mb-1.5 text-sm font-semibold text-ink-2">{t("When will it be delivered?")}</p>
                  <DayChoice value={day} onChange={setDay} />
                </div>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-ink-2">
                    {t("Message to the shop (optional)")}
                  </span>
                  <input
                    className={inputClass}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder={t("e.g. The rest will come next week")}
                    maxLength={300}
                  />
                </label>
              </div>
            )}

            {failed && (
              <p role="alert" className="mt-3 text-sm font-medium text-danger">
                {failed}
              </p>
            )}

            {actions.length > 0 && (
              <div className="no-print mt-4 flex flex-wrap gap-2">
                {actions.map((action) => (
                  <Button
                    key={action}
                    variant={action === "decline" ? "danger" : "primary"}
                    className={action === "decline" ? "border border-danger/40" : ""}
                    disabled={busy}
                    onClick={() => act(action)}
                  >
                    {action === "decline" ? (
                      <XIcon size={18} />
                    ) : action === "accept" ? (
                      <CheckIcon size={18} />
                    ) : (
                      <TruckIcon size={18} />
                    )}
                    {t(ACTION_LABEL[action])}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </Card>
  );
}

export function InboxScreen() {
  const t = useT();
  const list = useResource<{ orders: InboxOrder[] }>("/api/distributor/orders");
  // A shop's order should appear without anyone pressing refresh.
  useAutoReload(list.reload, 15_000);
  // A link from the dashboard opens its order.
  const linked = useQuery("order");
  const [chosenFilter, setFilter] = useState<Filter | null>(null);
  const [chosen, setSelected] = useState<string | null | undefined>(undefined);
  const filter = chosenFilter ?? (linked ? "all" : "new");
  const selected = chosen === undefined ? linked : chosen;

  const orders = list.data?.orders ?? [];
  const has = FILTERS.find((entry) => entry.key === filter)!.has;
  const shown = orders.filter(has);
  // What is on its way is read by delivery day, the earliest first.
  if (filter === "progress") shown.sort((a, b) => ((a.expected_date ?? "9") < (b.expected_date ?? "9") ? -1 : 1));

  return (
    <>
      <div className="no-print">
        <PageHeader
          title={t("Orders")}
          subtitle={t("Orders your shops have sent. New ones arrive here on their own.")}
          actions={
            <Button variant="secondary" onClick={list.reload}>
              {t("Refresh")}
            </Button>
          }
        />

        <div
          role="group"
          aria-label={t("Order status")}
          className="mb-4 inline-flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-line bg-surface p-1"
        >
          {FILTERS.map(({ key, label, has: matches }) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={`flex min-h-10 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 text-sm font-semibold transition-colors ${
                filter === key ? "bg-brand-soft text-brand-strong" : "text-ink-2 hover:bg-line/50"
              }`}
            >
              {t(label)}
              <span className="tabular-nums opacity-70">
                {orders.filter(matches).length}
              </span>
            </button>
          ))}
        </div>
      </div>

      {list.error && !list.data ? (
        <LoadError onRetry={list.reload} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)] lg:items-start">
          <Card className="no-print overflow-hidden">
            {list.loading ? (
              <div className="space-y-3 p-4">
                <Skeleton className="h-14" />
                <Skeleton className="h-14" />
                <Skeleton className="h-14" />
              </div>
            ) : shown.length === 0 ? (
              <EmptyState
                icon={<InboxIcon size={26} />}
                title={filter === "new" ? t("No new orders") : t("Nothing here")}
                body={
                  filter === "new"
                    ? t("When a shop sends an order it appears here within a few seconds.")
                    : t("No orders in this group yet.")
                }
              />
            ) : (
              <ul>
                {shown.map((order) => {
                  const active = order.id === selected;
                  return (
                    <li key={order.id} className="border-b border-line last:border-b-0">
                      <button
                        type="button"
                        onClick={() => setSelected(order.id)}
                        aria-current={active ? "true" : undefined}
                        className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors lg:px-5 ${
                          active ? "bg-brand-soft/60" : "hover:bg-surface-2"
                        }`}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{order.shop_name}</span>
                          <span className="block truncate text-sm text-ink-3">
                            {whenText(order.sent_at, t.lang)} · {t("{n} items", { n: order.line_count })}
                          </span>
                          <span className="mt-1 flex flex-wrap gap-1 empty:hidden">
                            <StepPills order={order} />
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <span className="font-semibold tabular-nums">{rupees(order.estimated_total)}</span>
                          <StatusPill status={order.status} audience="distributor" />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {selected ? (
            <div className={detailPanelClass}>
              <OrderPanel
                key={selected}
                id={selected}
                onClose={() => setSelected(null)}
                onChanged={list.reload}
              />
            </div>
          ) : (
            <Card className="no-print hidden lg:block">
              <EmptyState
                icon={<InboxIcon size={26} />}
                title={t("Select an order")}
                body={t("Pick an order on the left to see its items and accept, dispatch or deliver it.")}
              />
            </Card>
          )}
        </div>
      )}
    </>
  );
}
