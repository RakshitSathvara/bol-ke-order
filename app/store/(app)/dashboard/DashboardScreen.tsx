"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { StepPills } from "@/components/OrderProgress";
import { reminderText } from "@/components/StatusAlerts";
import {
  BellIcon,
  BoxIcon,
  ChevronRightIcon,
  ClockIcon,
  MicIcon,
  PulseIcon,
  ReceiptIcon,
  RepeatIcon,
} from "@/components/icons";
import {
  Card,
  EmptyState,
  LoadError,
  OrderRowBody,
  PageHeader,
  SectionTitle,
  Skeleton,
  Stat,
} from "@/components/ui";
import { send, useResource } from "@/lib/client/api";
import { useOnOrdersChanged } from "@/lib/client/statusWatch";
import { relativeDay, rupees, seconds, todayLine } from "@/lib/client/format";
import type { Reminder } from "@/lib/reminders/compute";
import type { Overview } from "@/lib/shop/types";
import { useT } from "@/lib/i18n";

const heroButton =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 text-[15px] font-semibold transition-opacity hover:opacity-90 disabled:opacity-50";

export function DashboardScreen() {
  const t = useT();
  const router = useRouter();
  const overview = useResource<Overview>("/api/store/overview");
  useOnOrdersChanged(overview.reload);
  const reminders = useResource<{ now: Reminder[] }>("/api/store/reminders");
  useOnOrdersChanged(reminders.reload);
  const now = reminders.data?.now ?? [];
  const [repeating, setRepeating] = useState(false);
  const data = overview.data;

  async function repeatLast(orderId: string) {
    setRepeating(true);
    const result = await send("POST", `/api/store/orders/${orderId}/repeat`);
    if (result.ok) router.push("/store");
    else setRepeating(false);
  }

  if (!data) {
    return (
      <>
        <PageHeader title={t("नमस्ते")} />
        {overview.error ? (
          <LoadError onRetry={overview.reload} />
        ) : (
          <div className="space-y-5">
            <Skeleton className="h-44" />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[0, 1, 2, 3].map((key) => (
                <Skeleton key={key} className="h-24" />
              ))}
            </div>
            <Skeleton className="h-64" />
          </div>
        )}
      </>
    );
  }

  const { draft, recent_orders: recent, month, counts, speed, top_items: top } = data;
  const last = recent[0];

  return (
    <>
      <PageHeader title={t("नमस्ते, {name}", { name: data.shop_name })} subtitle={todayLine(t.lang)} />

      {/* Today's order: the one thing this app is for. */}
      <section className="rise overflow-hidden rounded-3xl bg-brand px-5 py-6 text-on-brand shadow-card lg:px-8 lg:py-8">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="min-w-0 max-w-xl">
            <p className="text-sm font-semibold uppercase tracking-wider opacity-80">{t("आज का order")}</p>
            {draft.line_count === 0 ? (
              <>
                <h2 className="mt-1.5 text-[26px] font-bold leading-tight lg:text-[32px]">
                  {t("बोल कर order बनाइये")}
                </h2>
                <p className="mt-2 text-[15px] opacity-90 lg:text-base">
                  {t("Mic दबाइये, items बोलते जाइये, और “बस” बोलते ही पूरा order सुन लीजिये।")}{" "}
                  {t("{name} के catalogue से अपने आप मिल जाएगा।", { name: data.distributor_name })}
                </p>
              </>
            ) : (
              <>
                <h2 className="mt-1.5 text-[26px] font-bold leading-tight tabular-nums lg:text-[32px]">
                  {t("{n} items", { n: draft.line_count })} · {rupees(draft.estimated_total)}
                </h2>
                <p className="mt-2 text-[15px] opacity-90 lg:text-base">
                  {draft.open_questions > 0
                    ? t("{n} सवाल का जवाब बाकी है।", { n: draft.open_questions })
                    : t("Order तैयार है। एक बार सुन कर confirm कर दीजिये।")}
                </p>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {draft.preview.map((line, index) => (
                    <li
                      key={`${index}-${line.label}`}
                      className="rounded-full bg-on-brand/15 px-3 py-1 text-sm font-medium"
                    >
                      {line.label} × {line.quantity ?? "?"} {line.unit}
                    </li>
                  ))}
                  {draft.line_count > draft.preview.length && (
                    <li className="rounded-full bg-on-brand/15 px-3 py-1 text-sm font-medium">
                      {t("+{n} और", { n: draft.line_count - draft.preview.length })}
                    </li>
                  )}
                </ul>
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            <Link href="/store" className={`${heroButton} bg-on-brand text-brand`}>
              <MicIcon size={20} strokeWidth={2} />
              {draft.line_count === 0 ? t("Order बोलिये") : t("जारी रखिये")}
            </Link>
            {draft.line_count === 0 && last && (
              <button
                type="button"
                disabled={repeating}
                onClick={() => repeatLast(last.id)}
                className={`${heroButton} border border-on-brand/40`}
              >
                <RepeatIcon size={18} />
                {t("पिछला order दोहराइये")}
              </button>
            )}
          </div>
        </div>
      </section>

      {now.length > 0 && (
        <section className="mt-5">
          <SectionTitle>{t("Today's reminders")}</SectionTitle>
          <Card className="overflow-hidden">
            <ul>
              {now.map((reminder) => (
                <li key={reminder.keys[0]} className="border-b border-line last:border-b-0">
                  <Link href={reminder.href} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2 lg:px-5">
                    <BellIcon size={20} className={`shrink-0 ${reminder.type === "late" ? "text-danger" : "text-info"}`} />
                    <span className="min-w-0 flex-1 font-medium">{reminderText(reminder, t)}</span>
                    <ChevronRightIcon size={18} className="shrink-0 text-ink-3" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          icon={<ReceiptIcon />}
          label={t("इस महीने orders")}
          value={month.orders}
          sub={month.orders > 0 ? t("{amount} का माल", { amount: rupees(month.value) }) : t("अभी कोई नहीं")}
        />
        <Stat
          icon={<ClockIcon />}
          label={t("पिछला order")}
          value={last ? relativeDay(last.created_at, t.lang) : "—"}
          sub={last ? `${t("{n} items", { n: last.line_count })} · ${rupees(last.estimated_total)}` : t("अभी कोई नहीं")}
        />
        <Stat
          icon={<BoxIcon />}
          label={t("Catalogue")}
          value={counts.catalogue_items}
          sub={t("{n} अपने शब्द", { n: counts.own_words })}
        />
        <Stat
          icon={<PulseIcon />}
          tone={speed.median_total_ms !== null && speed.median_total_ms > 3000 ? "warn" : "neutral"}
          label={t("जवाब की रफ़्तार")}
          value={seconds(speed.median_total_ms)}
          sub={speed.median_total_ms === null ? t("अभी नापा नहीं") : t("बोलने से line तक")}
        />
      </div>

      <div className="mt-7 grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section>
          <SectionTitle
            aside={
              <Link href="/store/orders" className="text-sm font-semibold text-brand hover:underline">
                {t("सब देखिये")}
              </Link>
            }
          >
            {t("हाल के orders")}
          </SectionTitle>
          <Card className="overflow-hidden">
            {recent.length === 0 ? (
              <EmptyState
                icon={<ReceiptIcon size={26} />}
                title={t("अभी कोई order नहीं")}
                body={t("पहला order confirm करते ही यहाँ दिखेगा।")}
              />
            ) : (
              <ul>
                {recent.map((order) => (
                  <li key={order.id} className="border-b border-line last:border-b-0">
                    <Link
                      href={`/store/orders?order=${order.id}`}
                      className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-surface-2 lg:px-5"
                    >
                      <OrderRowBody order={order}>
                        <StepPills order={order} side="store" />
                      </OrderRowBody>
                      <ChevronRightIcon size={18} className="hidden text-ink-3 sm:block" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>

        <section>
          <SectionTitle>{t("बार-बार मंगाया")}</SectionTitle>
          <Card className="overflow-hidden">
            {top.length === 0 ? (
              <EmptyState
                icon={<BoxIcon size={26} />}
                title={t("अभी पता नहीं")}
                body={t("कुछ orders के बाद यहाँ आपके सबसे ज़्यादा चलने वाले items दिखेंगे।")}
              />
            ) : (
              <ul>
                {top.map((item) => (
                  <li
                    key={item.catalogue_item_id}
                    className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-b-0 lg:px-5"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.label}</p>
                      <p className="text-sm text-ink-3">
                        {t("पिछली बार")} {item.last_quantity ?? "?"} {item.last_unit}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-line/70 px-2.5 py-0.5 text-[13px] font-semibold text-ink-2">
                      {t("{n} बार", { n: item.times })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
      </div>
    </>
  );
}
