"use client";

import Link from "next/link";
import type { DistributorStep, StatusChange } from "@/lib/orders/statusAlerts";
import { useT } from "@/lib/i18n";
import { AlertIcon, CheckIcon, TruckIcon, XIcon } from "./icons";
import { IconButton } from "./ui";

export type Alert = StatusChange & { key: number };

/** What each step reads as on screen; the spoken version is lib/orders/statusAlerts.ts. */
export const STATUS_ALERT_TEXT: Record<DistributorStep, string> = {
  accepted: "{name} accepted your order",
  dispatched: "{name} dispatched your order",
  delivered: "{name} delivered your order",
  declined: "{name} declined your order",
};

const LOOK: Record<DistributorStep, { tone: string; Icon: typeof CheckIcon }> = {
  accepted: { tone: "border-brand/30 bg-brand-soft text-brand-strong", Icon: CheckIcon },
  dispatched: { tone: "border-info/30 bg-info-soft text-info", Icon: TruckIcon },
  delivered: { tone: "border-brand/30 bg-brand-soft text-brand-strong", Icon: CheckIcon },
  declined: { tone: "border-danger/30 bg-danger-soft text-danger", Icon: AlertIcon },
};

/** A distributor's reply, at the top of every store screen until closed or for 20 seconds. */
export function StatusAlerts({ alerts, onClose }: { alerts: Alert[]; onClose: (key: number) => void }) {
  const t = useT();
  if (alerts.length === 0) return null;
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
              {alert.note && <p className="mt-0.5 text-[15px]">“{alert.note}”</p>}
              <Link href="/store/orders" className="mt-1 inline-block text-sm font-semibold underline underline-offset-2">
                {t("Open Orders")}
              </Link>
            </div>
            <IconButton label={t("बंद कीजिये")} onClick={() => onClose(alert.key)} className="-mr-2 -mt-1 text-current">
              <XIcon size={18} />
            </IconButton>
          </div>
        );
      })}
    </div>
  );
}
