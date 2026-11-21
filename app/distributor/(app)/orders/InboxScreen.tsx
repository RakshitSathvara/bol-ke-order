"use client";

import { useState } from "react";
import { ArrowLeftIcon, CheckIcon, InboxIcon, PrinterIcon, TruckIcon, XIcon } from "@/components/icons";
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
import { rupees, whenText } from "@/lib/client/format";
import { actionsFor, type OrderAction } from "@/lib/distributor/status";
import type { InboxOrder, InboxOrderDetail, InboxStatus } from "@/lib/distributor/types";
import { useT } from "@/lib/i18n";

type Filter = "new" | "progress" | "delivered" | "declined" | "all";
const FILTERS: { key: Filter; label: string; has: (status: InboxStatus) => boolean }[] = [
  { key: "new", label: "New", has: (status) => status === "sent" },
  { key: "progress", label: "In progress", has: (status) => status === "accepted" || status === "dispatched" },
  { key: "delivered", label: "Delivered", has: (status) => status === "delivered" },
  { key: "declined", label: "Declined", has: (status) => status === "declined" },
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
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const order = detail.data?.order;

  async function act(action: OrderAction) {
    setBusy(true);
    setFailed(null);
    const result = await send<{ order: InboxOrderDetail }>(
      "POST",
      `/api/distributor/orders/${id}/status`,
      { action, note: note.trim() === "" ? null : note },
    );
    setBusy(false);
    if (result.ok) {
      detail.setData(result.data);
      setNote("");
      onChanged();
    } else if (result.status === 409) {
      setFailed(t("This order has already moved on. Showing the latest."));
      detail.reload();
      onChanged();
    } else setFailed(t("Could not update the order. Please try again."));
  }

  const actions = order ? actionsFor(order.status) : [];
  const unmatched = order?.lines.filter((line) => !line.matched).length ?? 0;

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
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-xl font-bold">{order.shop_name}</h2>
                <StatusPill status={order.status} audience="distributor" />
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
              <p className="mt-1 text-sm text-ink-3">{t(NEXT_STEP[order.status])}</p>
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
          {order.distributor_note && (
            <p className="border-b border-line bg-surface-2 px-4 py-3 text-[15px] lg:px-6">
              <span className="font-semibold">{t("Your note to the shop:")}</span> {order.distributor_note}
            </p>
          )}

          <div className="hidden grid-cols-[28px_minmax(0,1fr)_120px_70px_90px] gap-3 border-b border-line bg-surface-2 px-6 py-2.5 text-[13px] font-bold uppercase tracking-wider text-ink-3 sm:grid">
            <span>#</span>
            <span>{t("Item")}</span>
            <span className="text-right">{t("Quantity")}</span>
            <span className="text-right">{t("MRP")}</span>
            <span className="text-right">{t("Amount")}</span>
          </div>
          <ol>
            {order.lines.map((line, index) => (
              <li
                key={index}
                className="grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 sm:grid-cols-[28px_minmax(0,1fr)_120px_70px_90px] lg:px-6"
              >
                <span className="text-sm font-bold tabular-nums text-ink-3">{index + 1}</span>
                <span className="min-w-0">
                  <span className="block font-medium leading-snug">{line.label}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-ink-3">
                    {line.matched ? (line.code ?? t("No code")) : <Pill tone="warn">{t("Not in catalogue")}</Pill>}
                    <span className="tabular-nums sm:hidden">
                      {line.quantity ?? "?"} {line.unit}
                    </span>
                  </span>
                </span>
                <span className="hidden text-right tabular-nums sm:block">
                  <span className="block font-semibold">
                    {line.quantity ?? "?"} {line.unit}
                  </span>
                  {line.units !== null && line.units !== line.quantity && (
                    <span className="block text-xs text-ink-3">
                      = {line.units.toLocaleString("en-IN")} {line.sold_as}
                    </span>
                  )}
                </span>
                <span className="hidden text-right tabular-nums text-ink-2 sm:block">{rupees(line.mrp)}</span>
                <span className="text-right font-semibold tabular-nums">{rupees(line.line_total)}</span>
              </li>
            ))}
          </ol>

          <div className="border-t border-line bg-surface-2 px-4 py-4 lg:px-6">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm text-ink-2">
                {t("{n} items · estimated at MRP", { n: order.lines.length })}
                {unmatched > 0 && ` · ${t("{n} not in catalogue", { n: unmatched })}`}
              </p>
              <p className="text-2xl font-bold tabular-nums tracking-tight">{rupees(order.estimated_total)}</p>
            </div>

            {failed && (
              <p role="alert" className="mt-3 text-sm font-medium text-danger">
                {failed}
              </p>
            )}

            {actions.length > 0 && (
              <div className="no-print mt-4 space-y-3">
                {order.status === "sent" && (
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-semibold text-ink-2">
                      {t("Message to the shop (optional)")}
                    </span>
                    <input
                      className={inputClass}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      placeholder={t("e.g. Delivery tomorrow morning; Surf Excel 4 kg is out of stock")}
                      maxLength={300}
                    />
                  </label>
                )}
                <div className="flex flex-wrap gap-2">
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
  const [filter, setFilter] = useState<Filter>("new");
  const [selected, setSelected] = useState<string | null>(null);

  const orders = list.data?.orders ?? [];
  const has = FILTERS.find((entry) => entry.key === filter)!.has;
  const shown = orders.filter((order) => has(order.status));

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
                {orders.filter((order) => matches(order.status)).length}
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
