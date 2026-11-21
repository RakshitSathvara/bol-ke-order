"use client";

import { useState, type FormEvent } from "react";
import { ArrowLeftIcon, KeyIcon, PlusIcon, StoreIcon, XIcon } from "@/components/icons";
import {
  Button,
  Card,
  EmptyState,
  Field,
  LoadError,
  PageHeader,
  Pill,
  Skeleton,
  detailPanelClass,
  inputClass,
} from "@/components/ui";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/validate";
import { send, useResource } from "@/lib/client/api";
import { rupees, whenText } from "@/lib/client/format";
import type { ShopRow } from "@/lib/distributor/types";
import { useT } from "@/lib/i18n";

const FIELD_ERRORS: Record<string, string> = {
  shop_name: "Enter the shop's name.",
  owner_phone: "A phone number has 8 to 15 digits.",
  login_id: "Use 3 to 32 letters, digits, dots or dashes.",
  password: "Use at least {n} characters.",
};

function PanelHeader({ eyebrow, title, onClose }: { eyebrow: string; title: string; onClose: () => void }) {
  const t = useT();
  return (
    <div className="flex items-start gap-2 border-b border-line px-4 py-4 lg:px-5">
      <button
        type="button"
        onClick={onClose}
        aria-label={t("Back")}
        className="-ml-1.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-2 hover:bg-line/60 lg:hidden"
      >
        <ArrowLeftIcon />
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink-3">{eyebrow}</p>
        <h2 className="text-xl font-bold leading-snug">{title}</h2>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={t("Close")}
        className="hidden h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-3 hover:bg-line/60 lg:grid"
      >
        <XIcon size={18} />
      </button>
    </div>
  );
}

function AddShop({ onClose, onAdded }: { onClose: () => void; onAdded: (shop: ShopRow) => void }) {
  const t = useT();
  const [form, setForm] = useState({ name: "", phone: "", loginId: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [badField, setBadField] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }));
  const error = (field: string) => (badField === field ? t(FIELD_ERRORS[field] ?? "Could not add the shop. Please try again.", { n: MIN_PASSWORD_LENGTH }) : null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setBadField(null);
    setFailed(null);
    const result = await send<{ shop: ShopRow }>("POST", "/api/distributor/shops", {
      shop_name: form.name,
      owner_phone: form.phone,
      login_id: form.loginId,
      password: form.password,
    });
    setBusy(false);
    if (result.ok) onAdded(result.data.shop);
    else if (result.field) setBadField(result.field);
    else if (result.status === 409) setFailed(t("That login ID is already taken. Choose another."));
    else setFailed(t("Could not add the shop. Please try again."));
  }

  return (
    <Card as="form" onSubmit={submit} className="overflow-hidden">
      <PanelHeader eyebrow={t("New shop")} title={t("Add a shop")} onClose={onClose} />
      <div className="space-y-4 px-4 py-5 lg:px-5">
        <Field label={t("Shop name")} error={error("shop_name")}>
          <input className={inputClass} value={form.name} onChange={(e) => set("name")(e.target.value)} maxLength={80} required />
        </Field>
        <Field label={t("Owner's phone")} hint={t("Optional")} error={error("owner_phone")}>
          <input className={inputClass} type="tel" inputMode="tel" value={form.phone} onChange={(e) => set("phone")(e.target.value)} />
        </Field>
        <div className="rounded-xl border border-line bg-surface-2 p-3.5">
          <p className="text-sm font-semibold">{t("Login for the store site")}</p>
          <p className="text-sm text-ink-2">
            {t("Give these to the shop owner. They can change the password after signing in.")}
          </p>
          <div className="mt-3 space-y-3">
            <Field label={t("Login ID")} error={error("login_id")}>
              <input
                className={inputClass}
                value={form.loginId}
                onChange={(e) => set("loginId")(e.target.value.toLowerCase())}
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                required
              />
            </Field>
            <Field label={t("Password")} hint={t("At least {n} characters", { n: MIN_PASSWORD_LENGTH })} error={error("password")}>
              <input
                className={inputClass}
                type="text"
                value={form.password}
                onChange={(e) => set("password")(e.target.value)}
                autoComplete="off"
                minLength={MIN_PASSWORD_LENGTH}
                required
              />
            </Field>
          </div>
        </div>
        {failed && (
          <p role="alert" className="text-sm font-medium text-danger">
            {failed}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {t("Add shop")}
        </Button>
      </div>
    </Card>
  );
}

function ShopPanel({ shop, onClose }: { shop: ShopRow; onClose: () => void }) {
  const t = useT();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  async function reset(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNote(null);
    const result = await send("POST", `/api/distributor/shops/${shop.id}/password`, { password });
    setBusy(false);
    if (result.ok) {
      setPassword("");
      setNote({ tone: "ok", text: t("New password set. Pass it on to the shop.") });
    } else {
      setNote({
        tone: "bad",
        text: result.field === "password" ? t(FIELD_ERRORS.password, { n: MIN_PASSWORD_LENGTH }) : t("Could not set the password."),
      });
    }
  }

  return (
    <Card as="section" className="overflow-hidden">
      <PanelHeader eyebrow={t("Shop")} title={shop.name} onClose={onClose} />
      <dl className="grid grid-cols-2 gap-4 border-b border-line px-4 py-5 lg:px-5">
        <div>
          <dt className="text-sm font-semibold text-ink-3">{t("Orders")}</dt>
          <dd className="text-xl font-bold tabular-nums">{shop.orders}</dd>
        </div>
        <div>
          <dt className="text-sm font-semibold text-ink-3">{t("Value at MRP")}</dt>
          <dd className="text-xl font-bold tabular-nums">{rupees(shop.value)}</dd>
        </div>
        <div>
          <dt className="text-sm font-semibold text-ink-3">{t("Last order")}</dt>
          <dd className="font-medium">{whenText(shop.last_order_at, t.lang)}</dd>
        </div>
        <div>
          <dt className="text-sm font-semibold text-ink-3">{t("Phone")}</dt>
          <dd className="font-medium tabular-nums">
            {shop.owner_phone ? (
              <a href={`tel:${shop.owner_phone}`} className="underline underline-offset-2">
                {shop.owner_phone}
              </a>
            ) : (
              "—"
            )}
          </dd>
        </div>
      </dl>

      <div className="px-4 py-5 lg:px-5">
        <h3 className="flex items-center gap-2 font-bold">
          <KeyIcon size={18} />
          {t("Store site login")}
        </h3>
        {shop.login_id ? (
          <>
            <p className="mt-1 text-[15px]">
              {t("Login ID")} <span className="font-semibold">{shop.login_id}</span>
              <span className="text-ink-3">
                {" · "}
                {shop.last_login_at ? t("last signed in {when}", { when: whenText(shop.last_login_at, t.lang) }) : t("never signed in")}
              </span>
            </p>
            <form onSubmit={reset} className="mt-4 space-y-3">
              <Field
                label={t("Set a new password")}
                hint={t("For when the owner has forgotten it or is locked out")}
              >
                <input
                  className={inputClass}
                  type="text"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="off"
                  minLength={MIN_PASSWORD_LENGTH}
                  required
                />
              </Field>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" variant="secondary" disabled={busy}>
                  {t("Set password")}
                </Button>
                {note && (
                  <span role="status" className={`text-sm font-semibold ${note.tone === "ok" ? "text-brand" : "text-danger"}`}>
                    {note.text}
                  </span>
                )}
              </div>
            </form>
          </>
        ) : (
          <p className="mt-1 text-[15px] text-ink-2">{t("This shop has no login yet.")}</p>
        )}
      </div>
    </Card>
  );
}

export function ShopsScreen() {
  const t = useT();
  const list = useResource<{ shops: ShopRow[] }>("/api/distributor/shops");
  // A shop id, "new" for the add form, or null for nothing open.
  const [open, setOpen] = useState<string | null>(null);
  const shops = list.data?.shops ?? [];
  const current = open && open !== "new" ? (shops.find((shop) => shop.id === open) ?? null) : null;

  return (
    <>
      <PageHeader
        title={t("Shops")}
        subtitle={t("The shops that order from you, and their logins for the store site.")}
        actions={
          <Button onClick={() => setOpen("new")}>
            <PlusIcon size={18} />
            {t("Add shop")}
          </Button>
        }
      />

      {list.error && !list.data ? (
        <LoadError onRetry={list.reload} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
          <Card className="overflow-hidden">
            {list.loading ? (
              <div className="space-y-3 p-4">
                <Skeleton className="h-14" />
                <Skeleton className="h-14" />
              </div>
            ) : shops.length === 0 ? (
              <EmptyState
                icon={<StoreIcon size={26} />}
                title={t("No shops yet")}
                body={t("Add a shop to give its owner a login for the store site.")}
              />
            ) : (
              <ul>
                {shops.map((shop) => {
                  const active = shop.id === open;
                  return (
                    <li key={shop.id} className="border-b border-line last:border-b-0">
                      <button
                        type="button"
                        onClick={() => setOpen(shop.id)}
                        aria-current={active ? "true" : undefined}
                        className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors lg:px-5 ${
                          active ? "bg-brand-soft/60" : "hover:bg-surface-2"
                        }`}
                      >
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                          <StoreIcon />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{shop.name}</span>
                          <span className="block truncate text-sm text-ink-3">
                            {shop.login_id ? t("Login: {id}", { id: shop.login_id }) : t("No login")} ·{" "}
                            {shop.last_order_at ? t("last order {when}", { when: whenText(shop.last_order_at, t.lang) }) : t("no orders yet")}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <span className="font-semibold tabular-nums">{rupees(shop.value)}</span>
                          <Pill>{t(shop.orders === 1 ? "{n} order" : "{n} orders", { n: shop.orders })}</Pill>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {open === "new" ? (
            <div className={detailPanelClass}>
              <AddShop
                onClose={() => setOpen(null)}
                onAdded={(shop) => {
                  list.setData((data) => (data ? { shops: [...data.shops, shop] } : data));
                  setOpen(shop.id);
                }}
              />
            </div>
          ) : current ? (
            <div className={detailPanelClass}>
              <ShopPanel key={current.id} shop={current} onClose={() => setOpen(null)} />
            </div>
          ) : (
            <Card className="hidden lg:block">
              <EmptyState
                icon={<StoreIcon size={26} />}
                title={t("Select a shop")}
                body={t("See what a shop has ordered, or set a new password for its login.")}
              />
            </Card>
          )}
        </div>
      )}
    </>
  );
}
