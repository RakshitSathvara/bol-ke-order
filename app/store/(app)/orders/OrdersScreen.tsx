"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeftIcon, MicIcon, ReceiptIcon, RepeatIcon, TrashIcon } from "@/components/icons";
import {
  Button,
  Card,
  DeltaPill,
  EmptyState,
  LoadError,
  OrderRowBody,
  PageHeader,
  Skeleton,
  StatusPill,
  buttonClass,
} from "@/components/ui";
import type { OrderStatus, OrderView } from "@/domain/schema";
import { send, useResource } from "@/lib/client/api";
import { useOnOrdersChanged } from "@/lib/client/statusWatch";
import { dateTime, rupees } from "@/lib/client/format";
import type { OrderSummary } from "@/lib/shop/types";
import { useT, type Translate } from "@/lib/i18n";

type Filter = "all" | "draft" | "open" | "delivered" | "declined";
const FILTERS: { key: Filter; label: string; has: (status: OrderStatus) => boolean }[] = [
  { key: "all", label: "सब", has: () => true },
  { key: "draft", label: "चालू", has: (status) => status === "draft" },
  // With the distributor: sent, accepted or on its way.
  {
    key: "open",
    label: "Distributor के पास",
    has: (status) => status === "sent" || status === "accepted" || status === "dispatched",
  },
  { key: "delivered", label: "पहुँच गए", has: (status) => status === "delivered" },
  { key: "declined", label: "मना किए", has: (status) => status === "declined" },
];

/** Where an order stands, in a sentence. */
function statusLine(order: OrderView, t: Translate): string {
  const when = dateTime(order.updated_at);
  switch (order.status) {
    case "draft":
      return t("यह order अभी चालू है।");
    case "sent":
      return t("{when} को distributor को भेजा। जवाब का इंतज़ार है।", { when: order.sent_at ? dateTime(order.sent_at) : when });
    case "accepted":
      return t("Distributor ने {when} को मंज़ूर किया। माल तैयार हो रहा है।", { when });
    case "dispatched":
      return t("{when} को माल निकल चुका है।", { when });
    case "delivered":
      return t("{when} को माल पहुँच गया।", { when });
    case "declined":
      return t("Distributor ने {when} को मना कर दिया।", { when });
    default:
      return "";
  }
}

function OrderDetail({
  id,
  draft,
  onClose,
  onChanged,
}: {
  id: string;
  /** The open draft, part of which repeating an order replaces. */
  draft: Pick<OrderSummary, "line_count" | "lines_per_distributor"> | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useT();
  const router = useRouter();
  const detail = useResource<{ order: OrderView }>(`/api/store/orders/${id}`);
  useOnOrdersChanged(detail.reload);
  const [asking, setAsking] = useState<"repeat" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const order = detail.data?.order;
  const distributorName =
    order?.distributors.find((distributor) => distributor.id === order.distributor_id)?.name ?? null;
  // Repeating an order replaces only its own distributor's lines on the draft.
  const draftLines = !draft
    ? 0
    : order?.distributor_id
      ? (draft.lines_per_distributor[order.distributor_id] ?? 0)
      : draft.line_count;

  async function repeat() {
    setBusy(true);
    const result = await send("POST", `/api/store/orders/${id}/repeat`);
    if (result.ok) router.push("/store");
    else {
      setBusy(false);
      setFailed(t("Order दोहराया नहीं जा सका"));
    }
  }

  async function remove() {
    setBusy(true);
    const result = await send("DELETE", `/api/store/orders/${id}`);
    setBusy(false);
    if (result.ok) {
      onChanged();
      onClose();
    } else {
      setFailed(
        result.error === "not_allowed"
          ? t("Distributor इस order पर काम शुरू कर चुके हैं, अब वापस नहीं हो सकता")
          : t("Order वापस नहीं लिया जा सका"),
      );
      setAsking(null);
      detail.reload();
    }
  }

  return (
    <Card as="section" className="overflow-hidden">
      <div className="flex items-start gap-2 border-b border-line px-4 py-4 lg:px-6">
        <button
          type="button"
          onClick={onClose}
          aria-label={t("वापस")}
          className="-ml-1.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-2 hover:bg-line/60 lg:hidden"
        >
          <ArrowLeftIcon />
        </button>
        <div className="min-w-0 flex-1">
          {order ? (
            <>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-xl font-bold">{dateTime(order.created_at)}</h2>
                <StatusPill status={order.status} />
                {distributorName && order.status !== "draft" && (
                  <span className="text-[15px] font-semibold text-ink-2">{distributorName}</span>
                )}
              </div>
              <p className="mt-0.5 text-sm text-ink-2">{statusLine(order, t)}</p>
              {order.distributor_note && (
                <p className="mt-2 rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-[15px]">
                  <span className="font-semibold">{t("Distributor का संदेश:")}</span> {order.distributor_note}
                </p>
              )}
            </>
          ) : (
            <Skeleton className="h-12 w-56" />
          )}
        </div>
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
          <ol>
            {order.lines.map((line, index) => (
              <li
                key={index}
                className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 lg:px-6"
              >
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-line/70 text-xs font-bold tabular-nums text-ink-2">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium leading-snug">
                    {line.label ?? [line.item, line.variant, line.pack_size].filter(Boolean).join(" · ")}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    {/* Phones: the quantity sits under the name so the name has room. */}
                    <span className="text-sm font-medium tabular-nums text-ink-2 sm:hidden">
                      {line.quantity ?? "?"} {line.unit}
                    </span>
                    {line.delta_vs_last && line.delta_vs_last !== "same" && (
                      <DeltaPill delta={line.delta_vs_last} />
                    )}
                  </div>
                </div>
                <span className="hidden shrink-0 text-[15px] tabular-nums text-ink-2 sm:block">
                  {line.quantity ?? "?"} {line.unit}
                </span>
                <span className="w-20 shrink-0 text-right font-semibold tabular-nums">
                  {rupees(line.line_total)}
                </span>
              </li>
            ))}
          </ol>

          <div className="border-t border-line bg-surface-2 px-4 py-4 lg:px-6">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm text-ink-2">{t("{n} items · MRP पर अंदाज़ा", { n: order.lines.length })}</p>
              <p className="text-2xl font-bold tabular-nums tracking-tight">
                {rupees(order.estimated_total)}
              </p>
            </div>

            {failed && (
              <p role="alert" className="mt-3 text-sm font-medium text-danger">
                {failed}
              </p>
            )}

            {asking === "repeat" ? (
              <div className="mt-4 rounded-xl border border-warn-line bg-warn-soft p-3.5">
                <p className="font-semibold text-warn">
                  {distributorName
                    ? t("चालू order में {name} की {n} items हट जाएँगी और यह order उनकी जगह आ जाएगा।", {
                        name: distributorName,
                        n: draftLines,
                      })
                    : t("चालू order की {n} items हट जाएँगी और यह order उनकी जगह आ जाएगा।", { n: draftLines })}
                </p>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" disabled={busy} onClick={repeat}>
                    {t("हाँ, दोहराइये")}
                  </Button>
                  <Button size="sm" variant="secondary" disabled={busy} onClick={() => setAsking(null)}>
                    {t("रहने दीजिये")}
                  </Button>
                </div>
              </div>
            ) : asking === "delete" ? (
              <div className="mt-4 rounded-xl border border-danger/30 bg-danger-soft p-3.5">
                <p className="font-semibold text-danger">
                  {t("यह order distributor के पास से वापस आ जाएगा और नहीं भेजा जाएगा।")}
                </p>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="danger" className="border border-danger/40" disabled={busy} onClick={remove}>
                    {t("हाँ, वापस लीजिये")}
                  </Button>
                  <Button size="sm" variant="secondary" disabled={busy} onClick={() => setAsking(null)}>
                    {t("रहने दीजिये")}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap gap-2">
                {order.status === "draft" ? (
                  <Link href="/store" className={buttonClass("primary")}>
                    <MicIcon size={18} />
                    {t("जारी रखिये")}
                  </Link>
                ) : (
                  <Button
                    disabled={busy || order.lines.length === 0}
                    onClick={() => (draftLines > 0 ? setAsking("repeat") : repeat())}
                  >
                    <RepeatIcon size={18} />
                    {t("यही order दोहराइये")}
                  </Button>
                )}
                {/* Only until the distributor acts on it. */}
                {order.status === "sent" && (
                  <Button variant="danger" disabled={busy} onClick={() => setAsking("delete")}>
                    <TrashIcon size={18} />
                    {t("Order वापस लीजिये")}
                  </Button>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </Card>
  );
}

export function OrdersScreen() {
  const t = useT();
  const list = useResource<{ orders: OrderSummary[] }>("/api/store/orders");
  useOnOrdersChanged(list.reload);
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<string | null>(null);

  const orders = list.data?.orders ?? [];
  const has = FILTERS.find((entry) => entry.key === filter)!.has;
  const shown = orders.filter((order) => has(order.status));
  const draft = orders.find((order) => order.status === "draft") ?? null;

  return (
    <>
      <PageHeader
        title={t("Orders")}
        subtitle={t("आपके सारे orders और distributor के पास उनकी हालत।")}
        actions={
          <Link href="/store" className={buttonClass("primary")}>
            <MicIcon size={18} />
            {t("नया order")}
          </Link>
        }
      />

      <div
        role="group"
        aria-label={t("Order की स्थिति")}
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

      {list.error && !list.data ? (
        <LoadError onRetry={list.reload} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-start">
          <Card className="overflow-hidden">
            {list.loading ? (
              <div className="space-y-3 p-4">
                <Skeleton className="h-14" />
                <Skeleton className="h-14" />
                <Skeleton className="h-14" />
              </div>
            ) : shown.length === 0 ? (
              <EmptyState
                icon={<ReceiptIcon size={26} />}
                title={t("यहाँ कोई order नहीं")}
                body={t("Order बोल कर confirm कीजिये, वह यहाँ आ जाएगा।")}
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
                        <OrderRowBody order={order} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* Detail: beside the list on desktop, over it on phones. */}
          {selected ? (
            <div className="fixed inset-0 z-40 overflow-y-auto bg-bg p-4 lg:sticky lg:inset-auto lg:top-9 lg:z-auto lg:overflow-visible lg:bg-transparent lg:p-0">
              <OrderDetail
                key={selected}
                id={selected}
                draft={draft}
                onClose={() => setSelected(null)}
                onChanged={list.reload}
              />
            </div>
          ) : (
            <Card className="hidden lg:block">
              <EmptyState
                icon={<ReceiptIcon size={26} />}
                title={t("कोई order चुनिये")}
                body={t("बाईं तरफ़ से order दबाइये, उसकी सारी items यहाँ दिखेंगी।")}
              />
            </Card>
          )}
        </div>
      )}
    </>
  );
}
