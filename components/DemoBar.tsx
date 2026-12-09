"use client";

import Link from "next/link";
import type { Site } from "@/lib/auth/cookieNames";
import { useT } from "@/lib/i18n";
import { buttonClass } from "./ui";

/**
 * Across the top of either site in the demo (Plan 04, step 4): what is typed
 * here is shared with everyone, so a real shop signs in instead.
 */
export function DemoBar({ site, signIn }: { site: Site; signIn: boolean }) {
  const t = useT();
  return (
    <div className="no-print border-b border-warn-line bg-warn-soft">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-1.5 lg:px-10">
        <p className="min-w-0 text-[13px] font-semibold leading-snug text-warn">
          {site === "store"
            ? t("Demo shop: everything here is seen by everyone.")
            : t("Demo distributor: everything here is seen by everyone.")}
        </p>
        {signIn && (
          <Link href={`/${site}/login`} className={buttonClass("secondary", "sm", "shrink-0")}>
            {t("Sign in")}
          </Link>
        )}
      </div>
    </div>
  );
}
