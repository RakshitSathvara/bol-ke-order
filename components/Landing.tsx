"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n";
import { ChevronRightIcon, MicIcon, TruckIcon } from "./icons";
import { LanguageSwitch } from "./LanguageSwitch";

/** The front door: two sites, each with its own sign-in. */
export function Landing() {
  const t = useT();
  return (
    <main className="grid min-h-dvh place-items-center px-5 py-12">
      <div className="w-full max-w-3xl">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-bold uppercase tracking-wider text-ink-3">Bol ke Order</p>
          <LanguageSwitch />
        </div>
        <h1 className="mt-4 text-[34px] font-bold leading-tight tracking-tight lg:text-[44px]">
          {t("Speak it. The order is ready.")}
        </h1>
        <p className="mt-3 max-w-xl text-lg text-ink-2">
          {t("The shop builds its order by voice; the distributor sees it on their screen at once. Choose your site.")}
        </p>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Link
            href="/store/login"
            className="portal-store group rounded-3xl border border-line bg-surface p-6 shadow-card transition-colors hover:border-brand"
          >
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand text-on-brand">
              <MicIcon size={24} strokeWidth={2} />
            </span>
            <h2 className="mt-4 text-xl font-bold">{t("Shop")}</h2>
            <p className="mt-1 text-[15px] text-ink-2">
              {t("Order by voice, see past orders, and teach the app the words you use.")}
            </p>
            <span className="mt-4 inline-flex items-center gap-1 font-semibold text-brand">
              {t("Shop sign in")} <ChevronRightIcon size={18} />
            </span>
          </Link>

          <Link
            href="/distributor/login"
            className="portal-distributor group rounded-3xl border border-line bg-surface p-6 shadow-card transition-colors hover:border-brand"
          >
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand text-on-brand">
              <TruckIcon size={24} strokeWidth={2} />
            </span>
            <h2 className="mt-4 text-xl font-bold">{t("Distributor")}</h2>
            <p className="mt-1 text-[15px] text-ink-2">
              {t("Receive orders from your shops, accept and dispatch them, and manage your catalogue.")}
            </p>
            <span className="mt-4 inline-flex items-center gap-1 font-semibold text-brand">
              {t("Distributor sign in")} <ChevronRightIcon size={18} />
            </span>
          </Link>
        </div>
      </div>
    </main>
  );
}
