"use client";

import Image from "next/image";
import Link from "next/link";
import shopkeeper from "@/public/brand/kirana-shopkeeper.webp";
import logoMark from "@/public/brand/logo-mark.png";
import { useT } from "@/lib/i18n";
import { MicIcon, TruckIcon } from "./icons";
import { LanguageSwitch } from "./LanguageSwitch";
import { buttonClass } from "./ui";

/**
 * The front page: one line on what the app does, the picture of it, and a way
 * into each site. Each button opens that site's shared demo at once, with no
 * sign-in, in the site's own colour; under them, each site's sign-in opens
 * your own shop or business (Plan 04, decision 2).
 */
export function Landing() {
  const t = useT();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-6xl shrink-0 items-center justify-between gap-3 px-4 lg:h-20 lg:px-10">
        <span className="flex items-center gap-2.5">
          {/* The name beside it says what it is, so the mark itself is silent. */}
          <Image src={logoMark} alt="" width={40} height={40} loading="eager" className="h-10 w-10 shrink-0" />
          <span className="text-lg font-bold tracking-tight">{t("Bol ke Order")}</span>
        </span>
        <LanguageSwitch compact />
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 content-center gap-8 px-4 pb-14 pt-2 lg:grid-cols-[minmax(0,9fr)_minmax(0,11fr)] lg:items-center lg:gap-14 lg:px-10 lg:pb-20">
        <div className="order-2 lg:order-1">
          <h1 className="text-[30px] font-bold leading-[1.12] tracking-tight text-balance sm:text-[40px] lg:text-[44px]">
            {t("Speak your order once. Each distributor gets its own list.")}
          </h1>
          <p className="mt-4 max-w-md text-[17px] text-ink-2 text-pretty">
            {t("You hear when each one is accepted, dispatched and delivered.")}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/store" className={buttonClass("primary", "lg")}>
              <MicIcon size={20} strokeWidth={2} />
              {t("Speak an order")}
            </Link>
            {/* The distributor's button takes its site's teal from the same tokens. */}
            <span className="portal-distributor contents">
              <Link href="/distributor" className={buttonClass("primary", "lg")}>
                <TruckIcon size={20} />
                {t("Distributor dashboard")}
              </Link>
            </span>
          </div>
          <p className="mt-4 text-sm text-ink-3">{t("No sign-in: try both sides.")}</p>
          <p className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px] font-semibold">
            <Link href="/store/login" className="text-brand underline underline-offset-4">
              {t("Sign in for your shop")}
            </Link>
            <span className="portal-distributor contents">
              <Link href="/distributor/login" className="text-brand underline underline-offset-4">
                {t("Distributor sign in")}
              </Link>
            </span>
          </p>
        </div>

        {/* On a phone the picture comes first; on a laptop it sits to the right. */}
        <Image
          src={shopkeeper}
          alt={t("A shopkeeper speaks his order into a phone, and it goes out as two lists, one for each distributor.")}
          loading="eager"
          fetchPriority="high"
          placeholder="blur"
          sizes="(min-width: 1152px) 600px, (min-width: 1024px) 55vw, 100vw"
          className="order-1 h-auto w-full rounded-3xl shadow-pop ring-1 ring-line lg:order-2"
        />
      </main>
    </div>
  );
}
