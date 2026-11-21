"use client";

import Link from "next/link";
import type { Role } from "@/lib/auth/session";
import { useT } from "@/lib/i18n";
import { LanguageSwitch } from "./LanguageSwitch";
import { LoginForm } from "./LoginForm";
import { Logo } from "./PortalShell";

const TEXT = {
  store: {
    title: "Shop sign in",
    body: "Enter your login ID and password. Your distributor will have given them to you.",
    other: "Are you a distributor?",
    otherLink: "Go to the distributor site",
    otherHref: "/distributor/login",
  },
  distributor: {
    title: "Distributor sign in",
    body: "Orders from your shops, your catalogue and your customers.",
    other: "Run a shop?",
    otherLink: "Go to the store site",
    otherHref: "/store/login",
  },
} as const;

/** One site's sign-in page. */
export function LoginScreen({ role }: { role: Role }) {
  const t = useT();
  const text = TEXT[role];
  return (
    <main className={`portal-${role} grid min-h-dvh place-items-center px-5 py-10`}>
      <div className="w-full max-w-sm">
        <div className="flex items-center justify-between gap-3">
          <Logo role={role} />
          <LanguageSwitch compact />
        </div>
        <div className="mt-6 rounded-2xl border border-line bg-surface p-6 shadow-card">
          <h1 className="text-xl font-bold">{t(text.title)}</h1>
          <p className="mt-1 text-[15px] text-ink-2">{t(text.body)}</p>
          <div className="mt-5">
            <LoginForm role={role} />
          </div>
        </div>
        <p className="mt-5 text-center text-sm text-ink-3">
          {t(text.other)}{" "}
          <Link href={text.otherHref} className="font-semibold text-ink-2 underline underline-offset-2">
            {t(text.otherLink)}
          </Link>
        </p>
      </div>
    </main>
  );
}
