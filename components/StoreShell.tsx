"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { VOICE, reminderSaid } from "@/lib/assistant/say";
import { send, useResource } from "@/lib/client/api";
import { localDay } from "@/lib/client/format";
import {
  ORDERS_CHANGED,
  STATUS_SPEECH,
  useOnOrdersChanged,
  useOnPendingChanged,
  useOrderStatusWatch,
  type StatusSpeech,
} from "@/lib/client/statusWatch";
import { statusSpeech, type StatusChange } from "@/lib/orders/statusAlerts";
import type { Reminder } from "@/lib/reminders/compute";
import type { ReminderList } from "@/lib/reminders/store";
import type { ShopInfo } from "@/lib/shop/types";
import { useT } from "@/lib/i18n";
import { AssistantProvider, useAssistant } from "./Assistant";
import {
  BoxIcon,
  CalendarIcon,
  CartIcon,
  ChartIcon,
  HomeIcon,
  MenuIcon,
  MicIcon,
  PersonIcon,
  PulseIcon,
  ReceiptIcon,
  RupeeIcon,
  ShelfIcon,
  StoreIcon,
  XIcon,
} from "./icons";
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
  { href: "/store/customer", label: "Customer", icon: PersonIcon },
  { href: "/store/dashboard", label: "Dashboard", icon: HomeIcon },
  { href: "/store/orders", label: "Orders", icon: ReceiptIcon },
  { href: "/store/pending", label: "Pending orders", icon: CartIcon },
  { href: "/store/monthly", label: "Monthly draft", icon: CalendarIcon },
  { href: "/store/stock", label: "My stock", icon: ShelfIcon },
  { href: "/store/payments", label: "Payments", icon: RupeeIcon },
  { href: "/store/accounts", label: "Day's accounts", icon: ChartIcon },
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
          className="rise absolute right-0 top-12 z-40 max-h-[calc(100dvh-5rem)] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-2 shadow-pop"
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

/** Reminders already told are not told again, so this only has to look now and then. */
const REMIND_EVERY_MS = 5 * 60_000;
/** How long one stays at the top; the dashboard keeps showing what is still true. */
const REMINDER_MS = 20_000;
const SPOKEN_IN = { hinglish: "hi", en: "en", gu: "gu" } as const;

/** Items waiting for an agency, beside the menu on every screen. */
function PendingLink() {
  const t = useT();
  const pending = useResource<{ items: unknown[] }>("/api/store/pending");
  useOnPendingChanged(pending.reload);
  useOnOrdersChanged(pending.reload);
  const count = pending.data?.items.length ?? 0;
  return (
    <Link
      href="/store/pending"
      aria-label={t("Pending orders: {n}", { n: count })}
      title={t("Pending orders")}
      className="relative grid h-10 w-10 place-items-center rounded-xl border border-line bg-surface text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
    >
      <CartIcon size={20} />
      {count > 0 && (
        <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-xs font-bold tabular-nums text-on-brand">
          {count}
        </span>
      )}
    </Link>
  );
}

export function StoreShell({ children }: { children: ReactNode }) {
  return (
    <div className="portal-store min-h-dvh">
      <AssistantProvider>
        <StoreFrame>{children}</StoreFrame>
      </AssistantProvider>
    </div>
  );
}

function StoreFrame({ children }: { children: ReactNode }) {
  const t = useT();
  const pathname = usePathname();
  const { speak } = useAssistant();
  const shop = useResource<ShopInfo>("/api/store/shop");
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const keyRef = useRef(1);
  const [reminders, setReminders] = useState<Reminder[]>([]);

  // The order page says it itself, since it pauses the mic while speaking; elsewhere the frame does.
  const tell = useCallback(
    (detail: StatusSpeech) => {
      if (window.dispatchEvent(new CustomEvent(STATUS_SPEECH, { detail, cancelable: true }))) {
        speak(detail.text, detail.language);
      }
    },
    [speak],
  );

  // A distributor accepted, dispatched, delivered or declined an order: show it and say it.
  const onChanges = useCallback((changes: StatusChange[]) => {
    const added = changes.map((change) => ({ ...change, key: keyRef.current++ }));
    setAlerts((current) => [...added, ...current].slice(0, 3));
    for (const alert of added) {
      setTimeout(() => setAlerts((current) => current.filter((one) => one.key !== alert.key)), ALERT_MS);
    }
    tell({ text: changes.map(statusSpeech) });
  }, [tell]);
  useOrderStatusWatch(onChanges);

  // What there is to know today: shown and said once each, while the app is open.
  const lang = t.lang;
  useEffect(() => {
    let stopped = false;
    let looking = false;
    async function look() {
      if (looking || document.visibilityState === "hidden") return;
      looking = true;
      try {
        const response = await fetch("/api/store/reminders");
        if (!response.ok || stopped) return;
        const { fresh } = (await response.json()) as ReminderList;
        if (fresh.length === 0 || stopped) return;
        setReminders((current) => [...fresh, ...current.filter((old) => !fresh.some((one) => one.keys[0] === old.keys[0]))]);
        setTimeout(() => setReminders((current) => current.filter((one) => !fresh.includes(one))), REMINDER_MS);
        const spoken = SPOKEN_IN[lang];
        tell({ text: fresh.map((reminder) => reminderSaid(spoken, reminder, localDay())), language: VOICE[spoken] });
        await send("POST", "/api/store/reminders", { keys: fresh.flatMap((reminder) => reminder.keys) });
      } catch {
        // Offline for now: looked at again on the next turn.
      } finally {
        looking = false;
      }
    }
    void look();
    const timer = setInterval(look, REMIND_EVERY_MS);
    document.addEventListener("visibilitychange", look);
    window.addEventListener(ORDERS_CHANGED, look);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener(ORDERS_CHANGED, look);
    };
  }, [lang, tell]);

  return (
    <>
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
            <PendingLink />
            <StoreMenu shop={shop.data} />
          </div>
        </div>
        <OfflineBanner />
      </header>
      <StatusAlerts
        alerts={alerts}
        onClose={(key) => setAlerts((current) => current.filter((one) => one.key !== key))}
        // The dashboard lists them itself.
        reminders={pathname === "/store/dashboard" ? [] : reminders}
        onCloseReminder={(reminder) => setReminders((current) => current.filter((one) => one !== reminder))}
      />
      <main className="px-4 pb-28 pt-5 lg:px-10 lg:pt-8">
        <div className="mx-auto w-full max-w-6xl">{children}</div>
      </main>
    </>
  );
}
