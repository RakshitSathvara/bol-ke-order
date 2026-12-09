"use client";

import Link from "next/link";
import { StepPills } from "@/components/OrderProgress";
import { BoxIcon, ChevronRightIcon, GearIcon, InboxIcon, StoreIcon, TruckIcon } from "@/components/icons";
import {
  Card,
  EmptyState,
  LoadError,
  PageHeader,
  SectionTitle,
  Skeleton,
  Stat,
  StatusPill,
} from "@/components/ui";
import { useAutoReload, useResource } from "@/lib/client/api";
import { rupees, whenText } from "@/lib/client/format";
import type { DistributorOverview, InboxOrder } from "@/lib/distributor/types";
import { useT } from "@/lib/i18n";

function OrderLink({ order }: { order: InboxOrder }) {
  const t = useT();
  return (
    <li className="border-b border-line last:border-b-0">
      <Link
        href={`/distributor/orders?order=${order.id}`}
        className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-surface-2 lg:px-5"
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
        <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row-reverse sm:items-center sm:gap-3">
          <span className="w-20 text-right font-semibold tabular-nums">
            {rupees(order.estimated_total)}
          </span>
          <StatusPill status={order.status} audience="distributor" />
        </span>
        <ChevronRightIcon size={18} className="hidden text-ink-3 sm:block" />
      </Link>
    </li>
  );
}

export function DashboardScreen() {
  const t = useT();
  const overview = useResource<DistributorOverview>("/api/distributor/overview");
  useAutoReload(overview.reload, 20_000);
  const data = overview.data;

  if (!data) {
    return (
      <>
        <PageHeader title={t("Dashboard")} />
        {overview.error ? (
          <LoadError onRetry={overview.reload} />
        ) : (
          <div className="space-y-5">
            <Skeleton className="h-36" />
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

  const { counts, month, today, waiting, deliveries, problems, recent, demand } = data;

  return (
    <>
      <PageHeader
        title={data.name}
        subtitle={t("Orders from your shops, at a glance.")}
        // The phone's tab bar has no room for it.
        actions={
          <Link
            href="/distributor/settings"
            aria-label={t("Settings")}
            className="grid h-11 w-11 place-items-center rounded-xl text-ink-2 hover:bg-surface-2 lg:hidden"
          >
            <GearIcon />
          </Link>
        }
      />

      <section className="rise overflow-hidden rounded-3xl bg-brand px-5 py-6 text-on-brand shadow-card lg:px-8 lg:py-7">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="min-w-0">
            <p className="text-sm font-semibold uppercase tracking-wider opacity-80">{t("Inbox")}</p>
            <h2 className="mt-1.5 text-[26px] font-bold leading-tight lg:text-[32px]">
              {counts.new === 0
                ? t("No new orders right now")
                : t(counts.new === 1 ? "{n} new order waiting" : "{n} new orders waiting", { n: counts.new })}
            </h2>
            <p className="mt-1.5 text-[15px] opacity-90 lg:text-base">
              {counts.new === 0
                ? t("New orders appear here the moment a shop sends them.")
                : t("Accept them so the shops know their stock is on the way.")}
            </p>
          </div>
          <Link
            href="/distributor/orders"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-on-brand px-5 text-[15px] font-semibold text-brand transition-opacity hover:opacity-90"
          >
            <InboxIcon size={20} />
            {t("Open orders")}
          </Link>
        </div>
      </section>

      <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          icon={<InboxIcon />}
          tone={counts.new > 0 ? "warn" : "neutral"}
          label={t("New orders")}
          value={counts.new}
          sub={today.orders > 0 ? t("{n} today · {amount}", { n: today.orders, amount: rupees(today.value) }) : t("None today yet")}
        />
        <Stat icon={<TruckIcon />} label={t("In progress")} value={counts.in_progress} sub={t("Accepted or dispatched")} />
        <Stat
          icon={<BoxIcon />}
          label={t("This month")}
          value={rupees(month.value)}
          sub={t(month.orders === 1 ? "{n} order · at your rates" : "{n} orders · at your rates", { n: month.orders })}
        />
        <Stat
          icon={<StoreIcon />}
          label={t("Shops")}
          value={counts.shops}
          sub={t("{n} catalogue items", { n: counts.catalogue_items })}
        />
      </div>

      {[
        { title: t("Problems reported"), orders: problems },
        { title: t("To deliver, by day"), orders: deliveries },
      ].map(
        ({ title, orders }) =>
          orders.length > 0 && (
            <section key={title} className="mt-7">
              <SectionTitle>{title}</SectionTitle>
              <Card className="overflow-hidden">
                <ul>
                  {orders.map((order) => (
                    <OrderLink key={order.id} order={order} />
                  ))}
                </ul>
              </Card>
            </section>
          ),
      )}

      <div className="mt-7 grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section>
          <SectionTitle
            aside={
              <Link href="/distributor/orders" className="text-sm font-semibold text-brand hover:underline">
                {t("All orders")}
              </Link>
            }
          >
            {waiting.length > 0 ? t("Waiting for you") : t("Recent orders")}
          </SectionTitle>
          <Card className="overflow-hidden">
            {recent.length === 0 ? (
              <EmptyState
                icon={<InboxIcon size={26} />}
                title={t("No orders yet")}
                body={t("When a shop sends an order, it shows up here.")}
              />
            ) : (
              <ul>
                {(waiting.length > 0 ? waiting : recent).map((order) => (
                  <OrderLink key={order.id} order={order} />
                ))}
              </ul>
            )}
          </Card>
        </section>

        <section>
          <SectionTitle>{t("Most ordered · last 30 days")}</SectionTitle>
          <Card className="overflow-hidden">
            {demand.length === 0 ? (
              <EmptyState
                icon={<BoxIcon size={26} />}
                title={t("Nothing to show yet")}
                body={t("Once shops order, you will see what moves fastest.")}
              />
            ) : (
              <ul>
                {demand.map((item) => (
                  <li
                    key={item.catalogue_item_id}
                    className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-b-0 lg:px-5"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.label}</p>
                      <p className="text-sm text-ink-3">
                        {item.code ?? t("No code")} · {t(item.orders === 1 ? "{n} order" : "{n} orders", { n: item.orders })}
                      </p>
                    </div>
                    <span className="shrink-0 text-right font-semibold tabular-nums">
                      {item.units.toLocaleString("en-IN")}
                      <span className="block text-xs font-normal text-ink-3">{item.sold_as}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
      </div>

      {waiting.length > 0 && (
        <section className="mt-7">
          <SectionTitle>{t("Recent orders")}</SectionTitle>
          <Card className="overflow-hidden">
            <ul>
              {recent.map((order) => (
                <OrderLink key={order.id} order={order} />
              ))}
            </ul>
          </Card>
        </section>
      )}

      <p className="mt-4 text-sm text-ink-3">{t("This page refreshes itself every 20 seconds.")}</p>
    </>
  );
}
