"use client";

import Link from "next/link";
import type { DistributorStep, StatusChange } from "@/lib/orders/statusAlerts";
import { useT, type Translate } from "@/lib/i18n";
import { dayText, monthText } from "@/lib/client/format";
import type { Reminder } from "@/lib/reminders/compute";
import { AlertIcon, BellIcon, CheckIcon, TruckIcon, XIcon } from "./icons";
import { IconButton } from "./ui";

export type Alert = StatusChange & { key: number };

/** What each step reads as on screen; the spoken version is lib/orders/statusAlerts.ts. */
export const STATUS_ALERT_TEXT: Record<DistributorStep, string> = {
  accepted: "{name} accepted your order",
  partly: "{name} accepted your order, but not all of it",
  new_date: "{name} changed the delivery day",
  agreed: "{name} agreed with the problem you reported",
  replied: "{name} replied about the problem you reported",
  dispatched: "{name} dispatched your order",
  delivered: "{name} delivered your order",
  declined: "{name} declined your order",
};

const LOOK: Record<DistributorStep, { tone: string; Icon: typeof CheckIcon }> = {
  accepted: { tone: "border-brand/30 bg-brand-soft text-brand-strong", Icon: CheckIcon },
  partly: { tone: "border-warn-line bg-warn-soft text-warn", Icon: AlertIcon },
  new_date: { tone: "border-info/30 bg-info-soft text-info", Icon: TruckIcon },
  agreed: { tone: "border-brand/30 bg-brand-soft text-brand-strong", Icon: CheckIcon },
  replied: { tone: "border-info/30 bg-info-soft text-info", Icon: AlertIcon },
  dispatched: { tone: "border-info/30 bg-info-soft text-info", Icon: TruckIcon },
  delivered: { tone: "border-brand/30 bg-brand-soft text-brand-strong", Icon: CheckIcon },
  declined: { tone: "border-danger/30 bg-danger-soft text-danger", Icon: AlertIcon },
};

/** A reminder in the screen's language: its dates are written out here. */
export const reminderText = (reminder: Reminder, t: Translate): string =>
  t(reminder.text, {
    ...reminder.values,
    ...(reminder.values.day ? { day: dayText(String(reminder.values.day), t.lang) } : {}),
    ...(reminder.values.month ? { month: monthText(String(reminder.values.month), t.lang) } : {}),
  });

/** A distributor's reply, at the top of every store screen until closed or for 20 seconds. */
export function StatusAlerts({
  alerts,
  onClose,
  reminders,
  onCloseReminder,
}: {
  alerts: Alert[];
  onClose: (key: number) => void;
  /** Told once each, the most urgent first. */
  reminders: Reminder[];
  onCloseReminder: (reminder: Reminder) => void;
}) {
  const t = useT();
  if (alerts.length === 0 && reminders.length === 0) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed inset-x-0 top-16 z-40 mx-auto flex w-full max-w-2xl flex-col gap-2 px-4 lg:top-20"
    >
      {alerts.map((alert) => {
        const { tone, Icon } = LOOK[alert.status];
        return (
          <div key={alert.key} className={`rise flex items-start gap-3 rounded-2xl border px-4 py-3 shadow-pop ${tone}`}>
            <Icon size={22} className="mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-[16px] font-semibold leading-snug">
                {t(STATUS_ALERT_TEXT[alert.status], { name: alert.distributor })}
              </p>
              {alert.day && <p className="mt-0.5 text-[15px]">{t("Delivery: {day}", { day: dayText(alert.day, t.lang) })}</p>}
              {alert.note && <p className="mt-0.5 text-[15px]">“{alert.note}”</p>}
              <Link href={`/store/orders?order=${alert.id}`} className="mt-1 inline-block text-sm font-semibold underline underline-offset-2">
                {alert.status === "delivered" ? t("Check your delivery") : t("Open Orders")}
              </Link>
            </div>
            <IconButton label={t("बंद कीजिये")} onClick={() => onClose(alert.key)} className="-mr-2 -mt-1 text-current">
              <XIcon size={18} />
            </IconButton>
          </div>
        );
      })}
      {reminders.slice(0, 3).map((reminder) => (
        <div
          key={reminder.keys[0]}
          className="rise flex items-start gap-3 rounded-2xl border border-info/30 bg-info-soft px-4 py-3 text-info shadow-pop"
        >
          <BellIcon size={22} className="mt-0.5 shrink-0" />
          <Link
            href={reminder.href}
            onClick={() => onCloseReminder(reminder)}
            className="min-w-0 flex-1 text-[16px] font-semibold leading-snug"
          >
            {reminderText(reminder, t)}
          </Link>
          <IconButton label={t("बंद कीजिये")} onClick={() => onCloseReminder(reminder)} className="-mr-2 -mt-1 text-current">
            <XIcon size={18} />
          </IconButton>
        </div>
      ))}
    </div>
  );
}
