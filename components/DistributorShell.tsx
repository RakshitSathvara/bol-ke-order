"use client";

import type { ReactNode } from "react";
import { useResource } from "@/lib/client/api";
import type { DistributorProfile } from "@/lib/distributor/types";
import { BoxIcon, GearIcon, HomeIcon, InboxIcon, StoreIcon } from "./icons";
import { PortalShell, type NavItem } from "./PortalShell";

const NAV: NavItem[] = [
  { href: "/distributor", label: "Dashboard", icon: HomeIcon },
  { href: "/distributor/orders", label: "Orders", icon: InboxIcon },
  { href: "/distributor/catalogue", label: "Catalogue", icon: BoxIcon },
  { href: "/distributor/shops", label: "Shops", icon: StoreIcon },
  { href: "/distributor/settings", label: "Settings", icon: GearIcon },
];

/** The distributor site's frame. */
export function DistributorShell({ children }: { children: ReactNode }) {
  const profile = useResource<DistributorProfile>("/api/distributor/profile");
  return (
    <PortalShell role="distributor" nav={NAV} tabs={NAV} title={profile.data?.distributor.name}>
      {children}
    </PortalShell>
  );
}
