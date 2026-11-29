"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useResource } from "@/lib/client/api";
import { SpeechPlayer } from "@/lib/client/speech";
import { STATUS_SPEECH, useOrderStatusWatch } from "@/lib/client/statusWatch";
import { statusSpeech, type StatusChange } from "@/lib/orders/statusAlerts";
import type { ShopInfo } from "@/lib/shop/types";
import { useT } from "@/lib/i18n";
import { BoxIcon, HomeIcon, MenuIcon, MicIcon, PulseIcon, ReceiptIcon, StoreIcon, XIcon } from "./icons";
import { LanguageSwitch } from "./LanguageSwitch";
import { OfflineBanner } from "./OfflineBanner";
import { Logo, SiteSwitch, type NavItem } from "./PortalShell";
import { StatusAlerts, type Alert } from "./StatusAlerts";

/** How long a distributor's reply stays at the top of the screen. */
const ALERT_MS = 20_000;

/**
 * The store site's frame (Plan 03, decisions 3 and 4). The order page is the
 * home and needs the whole screen, so there is no sidebar or tab bar: the
 * other screens are in a menu, and the top-right corner still opens the
 * distributor site.
 */
export const STORE_NAV: NavItem[] = [
  { href: "/store", label: "Speak an order", icon: MicIcon },
  { href: "/store/dashboard", label: "Dashboard", icon: HomeIcon },
  { href: "/store/orders", label: "Orders", icon: ReceiptIcon },
  { href: "/store/catalogue", label: "Catalogue", icon: BoxIcon },
  { href: "/store/activity", label: "Activity", icon: PulseIcon },
  { href: "/store/shop", label: "दुकान", icon: StoreIcon },
];

function StoreMenu({ shop }: { shop: ShopInfo | null }) {
  const t = useT();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement | null>(null);

  // Escape or a tap anywhere else closes it.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointer = (event: PointerEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="store-menu"
        aria-label={t("Menu")}
        onClick={() => setOpen((current) => !current)}
        className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-surface text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
      >
        {open ? <XIcon size={20} /> : <MenuIcon size={20} />}
      </button>
      {open && (
        <div
          id="store-menu"
          className="rise absolute right-0 top-12 z-40 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-surface p-2 shadow-pop"
        >
          <nav aria-label={t("Main")} className="flex flex-col gap-0.5">
            {STORE_NAV.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors ${
                    active ? "bg-brand-soft font-semibold text-brand-strong" : "text-ink-2 hover:bg-line/50 hover:text-ink"
                  }`}
                >
                  <Icon size={20} />
                  {t(label)}
                </Link>
              );
            })}
          </nav>
          {/* On a laptop the language switch is in the top bar. */}
          <div className="mt-2 border-t border-line px-1 pt-3 lg:hidden">
            <LanguageSwitch className="flex w-full" />
          </div>
          {shop && (
            <p className="mt-2 border-t border-line px-3 pb-1 pt-2.5 text-xs text-ink-3">
              <span className="block font-semibold text-ink-2">{shop.shop.name}</span>
              {t("Distributors: {names}", { names: shop.distributors.map((one) => one.name).join(", ") })}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function StoreShell({ children }: { children: ReactNode }) {
  const shop = useResource<ShopInfo>("/api/store/shop");
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const keyRef = useRef(1);
  const speakerRef = useRef<SpeechPlayer | null>(null);

  // A distributor accepted, dispatched, delivered or declined an order: show it and say it.
  const onChanges = useCallback((changes: StatusChange[]) => {
    const added = changes.map((change) => ({ ...change, key: keyRef.current++ }));
    setAlerts((current) => [...added, ...current].slice(0, 3));
    for (const alert of added) {
      setTimeout(() => setAlerts((current) => current.filter((one) => one.key !== alert.key)), ALERT_MS);
    }
    // The order page says it itself, since it pauses the mic while speaking; elsewhere the frame does.
    const sentences = changes.map(statusSpeech);
    const unclaimed = window.dispatchEvent(new CustomEvent(STATUS_SPEECH, { detail: sentences, cancelable: true }));
    if (unclaimed) {
      speakerRef.current ??= new SpeechPlayer();
      void speakerRef.current.say(sentences);
    }
  }, []);
  useOrderStatusWatch(onChanges);

  return (
    <div className="portal-store min-h-dvh">
      <header className="no-print sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 lg:h-16 lg:px-10">
          <Link href="/store" className="shrink-0 rounded-xl">
            <Logo role="store" compact />
          </Link>
          <div className="flex min-w-0 items-center gap-2">
            <div className="hidden lg:block">
              <LanguageSwitch compact />
            </div>
            <div className="lg:hidden">
              <SiteSwitch role="store" compact />
            </div>
            <div className="hidden lg:block">
              <SiteSwitch role="store" />
            </div>
            <StoreMenu shop={shop.data} />
          </div>
        </div>
        <OfflineBanner />
      </header>
      <StatusAlerts alerts={alerts} onClose={(key) => setAlerts((current) => current.filter((one) => one.key !== key))} />
      <main className="px-4 pb-16 pt-5 lg:px-10 lg:pt-8">
        <div className="mx-auto w-full max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
