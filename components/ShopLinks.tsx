"use client";

import { useState, type FormEvent } from "react";
import { formatPhone } from "@/lib/auth/phone";
import { send } from "@/lib/client/api";
import type { ShopList, ShopRow } from "@/lib/distributor/types";
import { useT } from "@/lib/i18n";
import { CheckIcon, StoreIcon } from "./icons";
import { Button, Card, Field, Pill, inputClass } from "./ui";

/**
 * The distributor's side of a link (Plan 04, step 6): shops asking to be
 * linked, "Add a shop", and the shops it asked or named. The Shops screen and
 * the distributor's setup both show these.
 */

export const asking = (list: ShopList) =>
  list.shops.filter((shop) => shop.status === "pending" && shop.requested_by === "shop");
export const linked = (list: ShopList) => list.shops.filter((shop) => shop.status === "active");
export const asked = (list: ShopList) =>
  list.shops.filter((shop) => shop.status === "declined" || (shop.status === "pending" && shop.requested_by === "distributor"));

/** Shops that ticked this distributor, or named its number: accept or decline each. */
export function AskingShops({ shops, onAnswered }: { shops: ShopRow[]; onAnswered: (next: ShopList) => void }) {
  const t = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function answer(shopId: string, yes: boolean) {
    setBusy(shopId);
    setFailed(false);
    const result = await send<ShopList>("PATCH", `/api/distributor/shops/${shopId}`, { action: yes ? "accept" : "decline" });
    setBusy(null);
    if (result.ok) onAnswered(result.data);
    else setFailed(true);
  }

  if (shops.length === 0) return null;
  return (
    <div className="space-y-3">
      {shops.map((shop) => (
        <Card key={shop.id} className="border-warn-line p-4">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-warn-soft text-warn">
              <StoreIcon />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{t("{name} wants to order from you", { name: shop.name })}</p>
              {shop.address && <p className="text-sm text-ink-2">{shop.address}</p>}
              {shop.owner_phone && (
                <a href={`tel:${shop.owner_phone}`} className="text-sm tabular-nums text-ink-2 underline underline-offset-2">
                  {formatPhone(shop.owner_phone)}
                </a>
              )}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" disabled={busy !== null} onClick={() => void answer(shop.id, true)}>
              <CheckIcon size={16} />
              {t("Accept")}
            </Button>
            <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => void answer(shop.id, false)}>
              {t("Decline")}
            </Button>
          </div>
        </Card>
      ))}
      {failed && (
        <p role="alert" className="text-sm font-medium text-danger">
          {t("Could not save. Please try again.")}
        </p>
      )}
    </div>
  );
}

const FIELD_ERRORS: Record<string, string> = {
  shop_name: "Enter the shop's name.",
  owner_phone: "Enter the owner's 10-digit mobile number.",
  not_a_shop: "This number is a distributor's, not a shop's.",
  demo: "Sign in to add your shops.",
};

/**
 * "Add a shop" by name and mobile number. A shop already with us gets a
 * request to accept; any other number is kept as an invitation until it signs
 * up. Nothing is sent to the number.
 */
export function AddShopForm({ onAdded }: { onAdded: (next: ShopList) => void }) {
  const t = useT();
  const [form, setForm] = useState({ name: "", phone: "" });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    setDone(false);
    const result = await send<ShopList>("POST", "/api/distributor/shops", { shop_name: form.name, owner_phone: form.phone });
    setBusy(false);
    if (result.ok) {
      setForm({ name: "", phone: "" });
      setDone(true);
      onAdded(result.data);
    } else setProblem(t(FIELD_ERRORS[result.field ?? result.error] ?? "Could not add the shop. Please try again."));
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label={t("Shop name")}>
        <input className={inputClass} value={form.name} onChange={(e) => set("name")(e.target.value)} maxLength={80} required />
      </Field>
      <Field label={t("Owner's mobile number")} hint={t("The shop is found by this number when it signs up.")}>
        <input
          className={inputClass}
          type="tel"
          inputMode="tel"
          placeholder="98765 43210"
          value={form.phone}
          onChange={(e) => set("phone")(e.target.value)}
          required
        />
      </Field>
      {problem && (
        <p role="alert" className="text-sm font-medium text-danger">
          {problem}
        </p>
      )}
      {done && (
        <p role="status" className="text-sm font-semibold text-brand">
          {t("Added. The shop sees your request when it opens the app.")}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {t("Add shop")}
      </Button>
    </form>
  );
}

/** Shops this distributor asked or named, and where each stands. */
export function InvitedShops({ list }: { list: ShopList }) {
  const t = useT();
  const shops = asked(list);
  if (shops.length === 0 && list.invites.length === 0) return null;
  return (
    <ul className="divide-y divide-line">
      {shops.map((shop) => (
        <li key={shop.id} className="flex items-center justify-between gap-3 px-4 py-3 lg:px-5">
          <span className="min-w-0 truncate font-medium">{shop.name}</span>
          {shop.status === "declined" ? (
            <Pill tone="danger">{t("Declined")}</Pill>
          ) : (
            <Pill tone="info">{t("Waiting for the shop")}</Pill>
          )}
        </li>
      ))}
      {list.invites.map((invite) => (
        <li key={invite.id} className="flex items-center justify-between gap-3 px-4 py-3 lg:px-5">
          <span className="min-w-0">
            <span className="block truncate font-medium">{invite.shop_name}</span>
            <span className="block text-sm tabular-nums text-ink-3">{formatPhone(invite.phone)}</span>
          </span>
          <Pill>{t("Not with us yet")}</Pill>
        </li>
      ))}
    </ul>
  );
}
