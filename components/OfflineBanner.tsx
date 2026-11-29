"use client";

import { useOffline } from "@/lib/client/online";
import { useT } from "@/lib/i18n";
import { AlertIcon } from "./icons";

/** "No internet connection", in each site's top bar while the phone is offline. */
export function OfflineBanner() {
  const t = useT();
  const offline = useOffline();
  if (!offline) return null;
  return (
    <p
      role="alert"
      className="no-print flex items-center justify-center gap-2 bg-danger-soft px-4 py-2 text-center text-[15px] font-semibold text-danger"
    >
      <AlertIcon size={18} className="shrink-0" />
      {t("No internet connection.")}
    </p>
  );
}
