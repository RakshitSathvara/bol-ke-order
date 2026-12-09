"use client";

import { useState, type ReactNode } from "react";
import { DISTRIBUTOR_COOKIE } from "@/domain/demo";
import { useResource } from "@/lib/client/api";
import type { DistributorProfile } from "@/lib/distributor/types";
import { useT } from "@/lib/i18n";
import { BoxIcon, GearIcon, HomeIcon, InboxIcon, RupeeIcon, StoreIcon } from "./icons";
import { PortalShell, type NavItem } from "./PortalShell";

const NAV: NavItem[] = [
  { href: "/distributor", label: "Dashboard", icon: HomeIcon },
  { href: "/distributor/orders", label: "Orders", icon: InboxIcon },
  { href: "/distributor/catalogue", label: "Catalogue", icon: BoxIcon },
  { href: "/distributor/payments", label: "Payments", icon: RupeeIcon },
  { href: "/distributor/shops", label: "Shops", icon: StoreIcon },
  { href: "/distributor/settings", label: "Settings", icon: GearIcon },
];

const A_YEAR = 60 * 60 * 24 * 365;

/**
 * Whose site this is: Sharma Traders or Gupta Agency. There is no sign-in, so
 * the choice is kept on this device, and the page reloads so that every
 * screen loads again as that distributor.
 */
function DistributorPicker({ profile }: { profile: DistributorProfile }) {
  const t = useT();
  const [choosing, setChoosing] = useState(false);
  if (profile.distributors.length < 2) return null;

  function choose(id: string) {
    if (id === profile.distributor.id) return;
    document.cookie = `${DISTRIBUTOR_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=${A_YEAR}; samesite=lax`;
    setChoosing(true);
    window.location.reload();
  }

  return (
    <label className="flex min-w-0 items-center gap-2.5 text-sm font-semibold text-ink-2">
      <span className="shrink-0">{t("Distributor")}</span>
      <select
        className="min-h-10 min-w-0 flex-1 rounded-xl border border-line-strong bg-surface px-3 text-[15px] font-semibold text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25 disabled:opacity-60 lg:w-60 lg:flex-none"
        value={profile.distributor.id}
        disabled={choosing}
        onChange={(event) => choose(event.target.value)}
      >
        {profile.distributors.map((distributor) => (
          <option key={distributor.id} value={distributor.id}>
            {distributor.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The distributor site's frame. */
export function DistributorShell({ children }: { children: ReactNode }) {
  const profile = useResource<DistributorProfile>("/api/distributor/profile");
  return (
    <PortalShell
      role="distributor"
      nav={NAV}
      // Settings leaves the phone's tab bar, which has room for five: the dashboard links to it.
      tabs={NAV.filter((item) => item.href !== "/distributor/settings")}
      title={profile.data?.distributor.name}
      picker={profile.data ? <DistributorPicker profile={profile.data} /> : undefined}
    >
      {children}
    </PortalShell>
  );
}
