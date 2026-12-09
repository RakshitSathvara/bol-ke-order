"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { Site } from "@/lib/auth/cookieNames";
import { formatPhone } from "@/lib/auth/phone";
import { send, useResource } from "@/lib/client/api";
import { forgetDevice } from "@/lib/client/session";
import { useT } from "@/lib/i18n";
import { Logo } from "./PortalShell";
import { LanguageSwitch } from "./LanguageSwitch";
import { Button, Card, Field, Skeleton, inputClass } from "./ui";

/** The other site, for a number that belongs to it (Plan 04, decision 6). */
const OTHER_SITE: Record<Site, { text: string; link: string; href: string }> = {
  store: {
    text: "This number is a distributor's. Sign in on the distributor site.",
    link: "Distributor sign in",
    href: "/distributor/login",
  },
  distributor: {
    text: "This number is a shop's. Sign in on the shop site.",
    link: "Sign in for your shop",
    href: "/store/login",
  },
};

/** Text the page picks in code, listed so tests/i18n.test.ts can check each has Hinglish and Gujarati. */
export const SIGN_IN_TEXT = [
  ...Object.values(OTHER_SITE).flatMap((other) => [other.text, other.link]),
  "Sign in for your shop",
  "Distributor sign in",
  "Open the demo shop",
  "Open the demo distributor",
  "Wrong code. {n} tries left.",
  "Wrong code.",
  "Something went wrong. Try again.",
];

type Problem = { text: string; other?: boolean };

/**
 * Sign-in for either site (Plan 04, step 4): the mobile number first, then
 * the code. Until codes go by SMS the code is a fixed one given to testers,
 * and it is never shown here (decision 4).
 */
export function SignIn({ site }: { site: Site }) {
  const t = useT();
  const status = useResource<{ sign_in: boolean }>("/api/auth/status");
  const [phone, setPhone] = useState("");
  // The number as the server wrote it back, once it has taken it.
  const [taken, setTaken] = useState<{ phone: string; sent: boolean } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  function explain(error: string, extra: { left?: unknown }): Problem {
    switch (error) {
      case "invalid_phone":
        return { text: t("Enter a 10-digit mobile number.") };
      case "other_site":
        return { text: t(OTHER_SITE[site].text), other: true };
      case "wrong_code":
        return {
          text:
            typeof extra.left === "number"
              ? t("Wrong code. {n} tries left.", { n: extra.left })
              : t("Wrong code."),
        };
      case "locked":
        return { text: t("Too many wrong codes. Try again in 15 minutes.") };
      case "busy":
        return { text: t("Too many tries just now. Wait a minute and try again.") };
      case "sign_in_off":
        return { text: t("Sign-in is off on this server.") };
      case "network":
        return { text: t("No internet connection.") };
      default:
        return { text: t("Something went wrong. Try again.") };
    }
  }

  async function askForCode(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const result = await send<{ phone: string; sent: boolean }>("POST", "/api/auth/code", { site, phone });
    setBusy(false);
    if (result.ok) {
      setTaken(result.data);
      setCode("");
    } else setProblem(explain(result.error, {}));
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (!taken) return;
    setBusy(true);
    setProblem(null);
    try {
      const response = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ site, phone: taken.phone, code }),
      });
      const body = (await response.json().catch(() => ({}))) as { next?: string; error?: string; left?: unknown };
      if (response.ok && body.next) {
        // A full load, so every screen starts again as this account.
        window.location.assign(body.next);
        return;
      }
      setProblem(explain(body.error ?? "failed", body));
    } catch {
      setProblem(explain("network", {}));
    }
    setBusy(false);
  }

  const title = site === "store" ? t("Sign in for your shop") : t("Distributor sign in");
  const off = status.data?.sign_in === false;

  return (
    <div className={`portal-${site} flex min-h-dvh flex-col`}>
      <header className="mx-auto flex h-16 w-full max-w-md shrink-0 items-center justify-between gap-3 px-4">
        <Link href="/" className="rounded-xl">
          <Logo role={site} />
        </Link>
        <LanguageSwitch compact />
      </header>

      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-14 pt-6">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="mt-1 text-[15px] text-ink-2">{t("Your mobile number, then the code.")}</p>

        <Card className="mt-6 p-5">
          {status.loading ? (
            <Skeleton className="h-36" />
          ) : off ? (
            <p className="text-[15px] font-medium text-ink-2">{t("Sign-in is off on this server.")}</p>
          ) : !taken ? (
            <form onSubmit={askForCode} className="space-y-4">
              <Field label={t("Mobile number")}>
                <span className="flex items-stretch gap-2">
                  <span className="grid min-h-11 place-items-center rounded-xl border border-line bg-surface-2 px-3 text-[15px] font-semibold text-ink-2">
                    +91
                  </span>
                  <input
                    className={inputClass}
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel-national"
                    placeholder="98765 43210"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    maxLength={16}
                    required
                    autoFocus
                  />
                </span>
              </Field>
              <Button type="submit" size="lg" className="w-full" disabled={busy}>
                {t("Get the code")}
              </Button>
            </form>
          ) : (
            <form onSubmit={verify} className="space-y-4">
              <p className="text-[15px] text-ink-2">
                {taken.sent
                  ? t("Enter the code sent to {phone}.", { phone: formatPhone(taken.phone) })
                  : t("Enter the code you were given for {phone}.", { phone: formatPhone(taken.phone) })}
              </p>
              <Field label={t("Code")}>
                <input
                  className={`${inputClass} text-center text-xl tracking-[0.4em] tabular-nums`}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9 ]*"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  maxLength={9}
                  required
                  autoFocus
                />
              </Field>
              <Button type="submit" size="lg" className="w-full" disabled={busy || code.trim() === ""}>
                {t("Sign in")}
              </Button>
              <button
                type="button"
                className="block text-sm font-semibold text-brand underline-offset-2 hover:underline"
                onClick={() => {
                  setTaken(null);
                  setProblem(null);
                }}
              >
                {t("Change number")}
              </button>
            </form>
          )}

          {problem && (
            <p role="alert" className="mt-4 text-sm font-medium text-danger">
              {problem.text}{" "}
              {problem.other && (
                <Link href={OTHER_SITE[site].href} className="font-semibold underline underline-offset-2">
                  {t(OTHER_SITE[site].link)}
                </Link>
              )}
            </p>
          )}
        </Card>

        <div className="mt-8 rounded-2xl border border-line bg-surface-2 px-4 py-3.5">
          <p className="text-sm text-ink-2">{t("Just looking? The demo needs no sign-in.")}</p>
          <Link
            href={`/${site}`}
            onClick={() => forgetDevice(site)}
            className="mt-1 inline-block text-[15px] font-semibold text-brand underline-offset-2 hover:underline"
          >
            {t(site === "store" ? "Open the demo shop" : "Open the demo distributor")}
          </Link>
        </div>
      </main>
    </div>
  );
}
