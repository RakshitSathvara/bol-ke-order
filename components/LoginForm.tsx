"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Role } from "@/lib/auth/session";
import { send } from "@/lib/client/api";
import { useT } from "@/lib/i18n";
import { Button, Field, inputClass } from "./ui";

/** One site's sign-in form. A wrong ID and a wrong password read the same. */
export function LoginForm({ role }: { role: Role }) {
  const router = useRouter();
  const t = useT();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await send("POST", "/api/auth/login", { role, login_id: loginId, password });
    if (result.ok) {
      router.replace(`/${role}`);
      return;
    }
    setError(
      result.status === 429
        ? "Too many wrong passwords. Try again in 15 minutes."
        : result.status === 401
          ? "The login ID or password is wrong."
          : "Could not sign in. Please try again.",
    );
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label={t("Login ID")}>
        <input
          name="login_id"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          value={loginId}
          onChange={(event) => setLoginId(event.target.value)}
          className={inputClass}
        />
      </Field>
      <Field label={t("Password")} error={error && t(error)}>
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className={inputClass}
        />
      </Field>
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {t("Sign in")}
      </Button>
    </form>
  );
}
