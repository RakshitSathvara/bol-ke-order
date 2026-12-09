"use client";

import { useState, type ReactNode } from "react";
import { DISTRIBUTOR_COOKIE } from "@/domain/demo";
import { useAutoReload, useResource } from "@/lib/client/api";
import { signOut } from "@/lib/client/session";
import type { DistributorProfile } from "@/lib/distributor/types";
import { useT } from "@/lib/i18n";
import { DemoBar } from "./DemoBar";
import { BoxIcon, GearIcon, HomeIcon, InboxIcon, StoreIcon } from "./icons";
import { PortalShell, type NavItem } from "./PortalShell";

const NAV: NavItem[] = [
  { href: "/distributor", label: "Dashboard", icon: HomeIcon },
  { href: "/distributor/orders", label: "Orders", icon: InboxIcon },
  { href: "/distributor/catalogue", label: "Catalogue", icon: BoxIcon },
  { href: "/distributor/shops", label: "Shops", icon: StoreIcon },
  { href: "/distributor/settings", label: "Settings", icon: GearIcon },
];

const A_YEAR = 60 * 60 * 24 * 365;

/**
 * In the demo, whose site this is: Sharma Traders or Gupta Agency. The choice
 * is kept on this device, and the page reloads so that every screen loads
 * again as that distributor. A signed-in distributor has no picker.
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

/** How often the frame looks again for shops asking to be linked. */
const PROFILE_EVERY_MS = 30_000;

/** The distributor site's frame. */
export function DistributorShell({ children }: { children: ReactNode }) {
  const profile = useResource<DistributorProfile>("/api/distributor/profile");
  useAutoReload(profile.reload, PROFILE_EVERY_MS);
  const data = profile.data;
  // The menu shows how many shops are asking (Plan 04, step 7).
  const nav = NAV.map((item) => (item.href === "/distributor/shops" ? { ...item, badge: data?.asking } : item));
  return (
    <PortalShell
      role="distributor"
      nav={nav}
      tabs={nav}
      title={data?.distributor.name}
      picker={data?.demo ? <DistributorPicker profile={data} /> : undefined}
      banner={data?.demo ? <DemoBar site="distributor" signIn={data.sign_in} /> : undefined}
      onSignOut={data && !data.demo ? () => void signOut("distributor") : undefined}
    >
      {children}
    </PortalShell>
  );
}
