"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { Site } from "@/lib/auth/cookieNames";
import { signOut } from "@/lib/client/session";
import { useT } from "@/lib/i18n";
import { LanguageSwitch } from "./LanguageSwitch";
import { Logo } from "./PortalShell";

/**
 * The frame of the first-time setup (Plan 04, steps 5 and 6): the logo, the
 * language, which step this is, and a way out. No menu: the site's screens
 * open once the setup is done.
 */
export function SetupFrame({
  site,
  step,
  steps,
  title,
  subtitle,
  children,
}: {
  site: Site;
  step: number;
  steps: number;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <div className={`portal-${site} flex min-h-dvh flex-col`}>
      <header className="mx-auto flex h-16 w-full max-w-xl shrink-0 items-center justify-between gap-3 px-4">
        <Link href="/" className="rounded-xl">
          <Logo role={site} />
        </Link>
        <span className="flex items-center gap-2">
          <LanguageSwitch compact />
          <button
            type="button"
            onClick={() => void signOut(site)}
            className="min-h-9 rounded-xl px-2.5 text-[13px] font-semibold text-ink-3 hover:bg-line/60 hover:text-ink"
          >
            {t("Sign out")}
          </button>
        </span>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pb-16 pt-4">
        <p className="text-sm font-semibold text-brand">{t("Step {n} of {total}", { n: step, total: steps })}</p>
        <h1 className="mt-0.5 text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-[15px] text-ink-2">{subtitle}</p>}
        <div className="mt-5">{children}</div>
      </main>
    </div>
  );
}
