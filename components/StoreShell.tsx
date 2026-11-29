"use client";

import type { ReactNode } from "react";
import { useResource } from "@/lib/client/api";
import type { ShopInfo } from "@/lib/shop/types";
import { BoxIcon, HomeIcon, PulseIcon, ReceiptIcon, StoreIcon } from "./icons";
import { useT } from "@/lib/i18n";
import { PortalShell, type NavItem } from "./PortalShell";

const NAV: NavItem[] = [
  { href: "/store", label: "Home", icon: HomeIcon },
  { href: "/store/orders", label: "Orders", icon: ReceiptIcon },
  { href: "/store/catalogue", label: "Catalogue", icon: BoxIcon },
  { href: "/store/activity", label: "Activity", icon: PulseIcon },
  { href: "/store/shop", label: "दुकान", icon: StoreIcon },
];
// Phones show four tabs around the mic; Activity is reached from दुकान.
const TABS = [NAV[0], NAV[1], NAV[2], NAV[4]];

/** The store site's frame: the shopkeeper's navigation, with the mic in the middle. */
export function StoreShell({ children }: { children: ReactNode }) {
  const t = useT();
  const shop = useResource<ShopInfo>("/api/store/shop");
  return (
    <PortalShell
      role="store"
      nav={NAV}
      tabs={TABS}
      action={{ href: "/store/order", label: "Order बोलिये" }}
      title={shop.data?.shop.name}
      subtitle={
        shop.data
          ? t("Distributors: {names}", { names: shop.data.distributors.map((one) => one.name).join(", ") })
          : undefined
      }
    >
      {children}
    </PortalShell>
  );
}
