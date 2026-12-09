"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import logoMark from "@/public/brand/logo-mark.png";
import { ChevronRightIcon, MicIcon, StoreIcon, TruckIcon, type HomeIcon } from "./icons";
import { useT } from "@/lib/i18n";
import { LanguageSwitch } from "./LanguageSwitch";
import { OfflineBanner } from "./OfflineBanner";

/**
 * The frame both sites share: a sidebar on a laptop, a top bar and tab bar on
 * a phone. Each site passes its own navigation, accent and name. In the demo
 * the top-right corner links to the other site; signed in, it signs out.
 */

export type Role = "store" | "distributor";

export type NavItem = {
  href: string;
  label: string;
  icon: typeof HomeIcon;
  /** A count beside the label, such as shops asking to be linked. */
  badge?: number;
};

function Badge({ count }: { count?: number }) {
  if (!count) return null;
  return (
    <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-warn px-1.5 text-[11px] font-bold leading-none text-white tabular-nums">
      {count}
    </span>
  );
}

/** The other site, linked from the top-right corner. */
const OTHER_SITE: Record<Role, { href: string; label: string; short: string; icon: typeof HomeIcon }> = {
  store: { href: "/distributor", label: "Distributor dashboard", short: "Distributor", icon: TruckIcon },
  distributor: { href: "/store", label: "Shop dashboard", short: "Shop", icon: StoreIcon },
};

export function Logo({
  role,
  compact = false,
  squeeze = false,
}: {
  role: Role;
  compact?: boolean;
  /** Drop the name on a narrow phone, where the top bar is full. */
  squeeze?: boolean;
}) {
  const t = useT();
  return (
    <span className="flex items-center gap-2.5">
      {/* The name beside it says what it is, so the mark itself is silent. */}
      <Image src={logoMark} alt="" width={36} height={36} loading="eager" className="h-9 w-9 shrink-0" />
      <span className={`leading-tight ${squeeze ? "hidden min-[380px]:block" : ""}`}>
        <span className="block text-[17px] font-bold tracking-tight">{t("Bol ke Order")}</span>
        {!compact && (
          <span className="block text-xs font-medium text-ink-3">
            {t(role === "store" ? "दुकान" : "Distributor")}
          </span>
        )}
      </span>
    </span>
  );
}

/** The other site's dashboard: its full name on a laptop, a short one on a phone. */
export function SiteSwitch({ role, compact = false }: { role: Role; compact?: boolean }) {
  const t = useT();
  const other = OTHER_SITE[role];
  const Icon = other.icon;
  return (
    <Link
      href={other.href}
      aria-label={compact ? t(other.label) : undefined}
      className={`flex shrink-0 items-center gap-2 rounded-xl border border-line bg-surface font-semibold text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink ${
        compact ? "min-h-9 px-2.5 text-[13px]" : "min-h-10 px-3.5 text-sm"
      }`}
    >
      <Icon size={compact ? 16 : 18} />
      {t(compact ? other.short : other.label)}
      {!compact && <ChevronRightIcon size={16} className="text-ink-3" />}
    </Link>
  );
}

export function PortalShell({
  role,
  nav,
  tabs,
  action,
  title,
  subtitle,
  picker,
  banner,
  onSignOut,
  children,
}: {
  role: Role;
  /** Every destination, for the sidebar. */
  nav: NavItem[];
  /** The destinations a phone's tab bar has room for (four with an action, five without). */
  tabs: NavItem[];
  /** The site's main action: a button in the sidebar and the raised middle tab. */
  action?: { href: string; label: string };
  /** Whose site this is, shown at the foot of the sidebar. */
  title?: string;
  subtitle?: string;
  /** Whose site this is, chosen in the top bar: beside the other site's link on a laptop, on a row of its own on a phone. */
  picker?: ReactNode;
  /** A bar across the top, such as the demo's. */
  banner?: ReactNode;
  /** Signed in: the corner signs out instead of opening the other site. */
  onSignOut?: () => void;
  children: ReactNode;
}) {
  const t = useT();
  const pathname = usePathname();
  const home = `/${role}`;
  const isActive = (href: string) =>
    href === home ? pathname === home : pathname === href || pathname.startsWith(`${href}/`);

  const half = Math.ceil(tabs.length / 2);

  return (
    <div className={`portal-${role} min-h-dvh lg:grid lg:grid-cols-[264px_minmax(0,1fr)]`}>
      {/* Laptop: sidebar */}
      <aside className="no-print sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface px-4 py-5 lg:flex">
        <Link href={home} className="rounded-xl px-2 py-1">
          <Logo role={role} />
        </Link>

        {action && (
          <Link
            href={action.href}
            aria-current={isActive(action.href) ? "page" : undefined}
            className="mt-6 flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-brand px-4 text-[15px] font-semibold text-on-brand shadow-card transition-colors hover:bg-brand-strong"
          >
            <MicIcon size={20} strokeWidth={2} />
            {t(action.label)}
          </Link>
        )}

        <nav aria-label={t("Main")} className="mt-6 flex flex-col gap-1">
          {nav.map(({ href, label, icon: Icon, badge }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors ${
                  active
                    ? "bg-brand-soft font-semibold text-brand-strong"
                    : "text-ink-2 hover:bg-line/50 hover:text-ink"
                }`}
              >
                <Icon size={20} />
                {t(label)}
                <Badge count={badge} />
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto rounded-2xl border border-line bg-surface-2 p-3">
          <p className="truncate text-sm font-semibold">{title ?? " "}</p>
          <p className="truncate text-xs text-ink-3">{subtitle ?? " "}</p>
          <LanguageSwitch className="mt-3 flex w-full" />
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="mt-2 min-h-9 w-full rounded-xl text-sm font-semibold text-ink-2 hover:bg-line/60 hover:text-ink"
            >
              {t("Sign out")}
            </button>
          )}
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col">
        {/* Laptop: top bar, with the other site in the top-right corner */}
        <header
          className={`no-print hidden h-16 shrink-0 items-center gap-4 border-b border-line bg-surface px-10 lg:flex ${
            picker ? "justify-between" : "justify-end"
          }`}
        >
          {picker}
          {!onSignOut && <SiteSwitch role={role} />}
        </header>
        <div className="hidden lg:block">
          <OfflineBanner />
          {banner}
        </div>

        {/* Phone: top bar, and the picker on a row of its own */}
        <header className="no-print sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur lg:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <Link href={home} className="shrink-0 rounded-xl">
              <Logo role={role} compact squeeze />
            </Link>
            <span className="flex min-w-0 items-center gap-2 pl-2">
              {/* A narrow phone has no room for the name; each page shows it as its heading. */}
              {!picker && <span className="hidden truncate text-sm font-medium text-ink-2 sm:block">{title}</span>}
              <LanguageSwitch compact />
              {onSignOut ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="flex min-h-9 shrink-0 items-center rounded-xl border border-line bg-surface px-2.5 text-[13px] font-semibold text-ink-2"
                >
                  {t("Sign out")}
                </button>
              ) : (
                <SiteSwitch role={role} compact />
              )}
            </span>
          </div>
          {picker && <div className="border-t border-line px-4 py-2">{picker}</div>}
          <OfflineBanner />
          {banner}
        </header>

        <main className="flex-1 px-4 pb-28 pt-5 lg:px-10 lg:pb-12 lg:pt-9">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>

        {/* Phone: tab bar */}
        <nav
          aria-label={t("Main")}
          className="no-print fixed inset-x-0 bottom-0 z-30 grid h-16 items-center border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
          style={{ gridTemplateColumns: `repeat(${tabs.length + (action ? 1 : 0)}, minmax(0, 1fr))` }}
        >
          {(action ? tabs.slice(0, half) : tabs).map((tab) => (
            <Tab key={tab.href} {...tab} active={isActive(tab.href)} />
          ))}
          {action &&
            (isActive(action.href) ? (
              // On the order screen the live mic sits in this slot (see OrderDesk).
              <span aria-hidden />
            ) : (
              <Link
                href={action.href}
                aria-label={t(action.label)}
                className="mx-auto -mt-6 grid h-14 w-14 place-items-center rounded-full bg-brand-vivid text-on-brand-vivid shadow-pop ring-4 ring-bg"
              >
                <MicIcon size={24} strokeWidth={2} />
              </Link>
            ))}
          {action &&
            tabs.slice(half).map((tab) => <Tab key={tab.href} {...tab} active={isActive(tab.href)} />)}
        </nav>
      </div>
    </div>
  );
}

function Tab({ href, label, icon: Icon, active, badge }: NavItem & { active: boolean }) {
  const t = useT();
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`relative flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
        active ? "text-brand" : "text-ink-3"
      }`}
    >
      <Icon size={22} />
      {t(label)}
      {badge ? (
        <span className="absolute right-[calc(50%-1.4rem)] top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-warn px-1 text-[10px] font-bold leading-none text-white tabular-nums">
          {badge}
        </span>
      ) : null}
    </Link>
  );
}
