"use client";

import type { DeliveryReason, OrderStatus } from "@/domain/schema";
import { dayText, localDay, whenText } from "@/lib/client/format";
import { useT } from "@/lib/i18n";
import { isLate, needsCheck, type OrderSteps } from "@/lib/orders/steps";
import { CheckIcon } from "./icons";
import { Pill } from "./ui";

/** Where a placed order stands after it was sent, read the same way on both sites. */

type Stepped = OrderSteps & { status: OrderStatus; partly?: boolean; sent_at: string | null };

export const DELIVERY_REASON_LABEL: Record<DeliveryReason, string> = {
  short: "Short",
  damaged: "Damaged",
  expired: "Expired",
  wrong_item: "Wrong item",
};

/** What to know about an order beside its status: late, expected, waiting for the shop, a problem. */
export function StepPills({ order, side = "distributor" }: { order: Stepped; side?: "store" | "distributor" }) {
  const t = useT();
  const moving = order.status === "accepted" || order.status === "dispatched";
  return (
    <>
      {order.partly && <Pill tone="warn">{t("Partly accepted")}</Pill>}
      {isLate(order, localDay()) ? (
        <Pill tone="danger">{t("Late")}</Pill>
      ) : (
        moving &&
        order.expected_date && (
          <Pill tone="info">{t("Delivery: {day}", { day: dayText(order.expected_date, t.lang) })}</Pill>
        )
      )}
      {needsCheck(order) && <Pill tone="warn">{side === "store" ? t("Check your delivery") : t("Waiting for shop to confirm")}</Pill>}
      {order.problem_status === "open" && <Pill tone="danger">{t("Problem reported")}</Pill>}
    </>
  );
}

/** Sent, accepted, dispatched, delivered, confirmed: what is done, with its time. */
export function OrderTimeline({ order }: { order: Stepped }) {
  const t = useT();
  if (order.status === "declined" || order.status === "draft" || order.status === "cancelled") return null;
  const reached = ["sent", "accepted", "dispatched", "delivered"].indexOf(order.status);
  const steps = [
    { label: t("Sent"), at: order.sent_at, done: true },
    { label: t("Accepted"), at: order.accepted_at, done: reached >= 1 },
    { label: t("Dispatched"), at: order.dispatched_at, done: reached >= 2 },
    { label: t("Delivered"), at: order.delivered_at, done: reached >= 3 },
    // An order delivered before the shop's check existed has no time for it, and needs none.
    { label: t("Confirmed by shop"), at: order.confirmed_at, done: reached >= 3 && !needsCheck(order) },
  ];
  return (
    <ol className="no-print flex flex-wrap gap-x-1 gap-y-2" aria-label={t("Where this order is")}>
      {steps.map((step) => (
        <li key={step.label} className="min-w-20 flex-1">
          <span className={`block h-1.5 rounded-full ${step.done ? "bg-brand" : "bg-line-strong/60"}`} />
          <span
            className={`mt-1.5 flex items-center gap-1 text-[13px] font-semibold ${step.done ? "text-ink" : "text-ink-3"}`}
          >
            {step.done && <CheckIcon size={14} className="shrink-0 text-brand" />}
            {step.label}
          </span>
          <span className="block text-xs text-ink-3">{step.done && step.at ? whenText(step.at, t.lang) : ""}</span>
        </li>
      ))}
    </ol>
  );
}
