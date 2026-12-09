"use client";

import { useState } from "react";
import { DELIVERY_REASON_LABEL } from "@/components/OrderProgress";
import { CartIcon, CheckIcon } from "@/components/icons";
import { Button, inputClass } from "@/components/ui";
import { DELIVERY_REASONS, type DeliveryReason, type OrderView, type SavedLine } from "@/domain/schema";
import { send } from "@/lib/client/api";
import { amountText, exactRupees } from "@/lib/client/format";
import { pendingChanged } from "@/lib/client/statusWatch";
import { useT } from "@/lib/i18n";

/** What the shop does about a placed order: the goods that were short, and the delivery. */

export const lineLabel = (line: SavedLine) =>
  line.label ?? [line.item, line.variant, line.pack_size].filter(Boolean).join(" · ");

export const acceptedLess = (line: SavedLine): boolean =>
  line.accepted_quantity !== null && line.quantity !== null && line.accepted_quantity < line.quantity;

/** An item the agency could not supply in full: where should the rest come from? */
export function ShortageChoice({
  order,
  line,
  lineIndex,
  onDone,
}: {
  order: OrderView;
  line: SavedLine;
  lineIndex: number;
  onDone: (order: OrderView) => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const missing = amountText((line.quantity ?? 0) - (line.accepted_quantity ?? 0));

  async function choose(action: "next_order" | "pending" | "ignored", distributorId?: string) {
    setBusy(true);
    const result = await send<{ order: OrderView }>("POST", `/api/store/orders/${order.id}/shortage`, {
      line_index: lineIndex,
      action,
      distributor_id: distributorId ?? null,
    });
    setBusy(false);
    setFailed(!result.ok);
    if (result.ok) {
      onDone(result.data.order);
      pendingChanged();
    }
  }

  if (line.shortage_action) {
    const done = {
      next_order: "The missing {n} {unit} are on your next order.",
      pending: "The missing {n} {unit} are on your pending orders.",
      ignored: "You chose to do without the missing {n} {unit}.",
    }[line.shortage_action];
    return <p className="mt-1 text-sm text-ink-2">{t(done, { n: missing, unit: line.unit })}</p>;
  }
  return (
    <div className="mt-2 rounded-xl border border-warn-line bg-warn-soft p-3">
      <p className="text-sm font-semibold text-warn">
        {t("{n} {unit} will not come. What should happen to them?", { n: missing, unit: line.unit })}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {(line.rates ?? [])
          .filter((rate) => rate.in_stock && rate.distributor_id !== order.distributor_id)
          .map((rate) => (
            <Button
              key={rate.distributor_id}
              size="sm"
              disabled={busy}
              onClick={() => choose("next_order", rate.distributor_id)}
            >
              {t("Order from {name}", {
                name: order.distributors.find((one) => one.id === rate.distributor_id)?.name ?? "",
              })}
              {rate.rate !== null && ` · ${exactRupees(rate.rate)}`}
            </Button>
          ))}
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => choose("pending")}>
          <CartIcon size={16} />
          {t("Add to pending orders")}
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => choose("ignored")}>
          {t("Do without")}
        </Button>
      </div>
      {failed && <p className="mt-2 text-sm font-medium text-danger">{t("That could not be saved. Check it and try again.")}</p>}
    </div>
  );
}

type Entry = { quantity: string; reason: DeliveryReason | ""; note: string };

/** "Check your delivery": all received with one tap, or what was short or bad. */
export function DeliveryCheck({
  order,
  onChecked,
}: {
  order: OrderView;
  onChecked: (order: OrderView) => void;
}) {
  const t = useT();
  const again = order.problem_status === "open";
  const lines = order.lines
    .map((line, index) => ({ line, index, due: line.accepted_quantity ?? line.quantity ?? 0 }))
    .filter((one) => one.due > 0);
  const [entries, setEntries] = useState<Record<number, Entry> | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [left, setLeft] = useState<string[]>([]);

  const openForm = () =>
    setEntries(
      Object.fromEntries(
        lines.map(({ line, index, due }) => [
          index,
          {
            quantity: String(line.received_quantity ?? due),
            reason: line.received_reason ?? "",
            note: line.received_note ?? "",
          },
        ]),
      ),
    );
  const change = (index: number, patch: Partial<Entry>) =>
    setEntries((current) => current && { ...current, [index]: { ...current[index], ...patch } });

  async function save(body: unknown) {
    setBusy(true);
    setFailed(null);
    const result = await send<{ order: OrderView; not_counted: string[] }>(
      "POST",
      `/api/store/orders/${order.id}/check`,
      body,
    );
    setBusy(false);
    if (!result.ok) {
      setFailed(t("That could not be saved. Check it and try again."));
      return;
    }
    setEntries(null);
    setLeft(result.data.not_counted);
    onChecked(result.data.order);
  }

  const short = ({ index, due }: { index: number; due: number }) =>
    entries !== null && entries[index].quantity !== "" && Number(entries[index].quantity) < due;
  const complete =
    entries !== null &&
    lines.every((one) => {
      const entry = entries[one.index];
      return entry.quantity !== "" && Number(entry.quantity) <= one.due && (!short(one) || entry.reason !== "");
    });

  if (order.confirmed_at && !again) {
    return left.length > 0 ? (
      <p className="mx-4 my-3 rounded-xl bg-warn-soft px-3.5 py-2.5 text-sm text-warn lg:mx-6">
        {t("Not added to your stock, because the box size is not known: {names}. Count them in My stock.", {
          names: left.join(", "),
        })}
      </p>
    ) : null;
  }

  return (
    <section className="border-b border-line bg-warn-soft/60 px-4 py-4 lg:px-6">
      <h3 className="text-lg font-bold">{again ? t("You reported a problem") : t("Check your delivery")}</h3>
      <p className="text-sm text-ink-2">
        {again
          ? t("The agency has not agreed yet. The amount in question is {amount}.", {
              amount: exactRupees(order.disputed_total),
            })
          : t("The order is complete once you say what arrived.")}
      </p>
      {order.problem_reply && (
        <p className="mt-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[15px]">
          <span className="font-semibold">{t("The agency replied:")}</span> {order.problem_reply}
        </p>
      )}
      {entries === null ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {!again && (
            <Button disabled={busy} onClick={() => save({})}>
              <CheckIcon size={18} />
              {t("All received")}
            </Button>
          )}
          <Button variant="secondary" disabled={busy} onClick={openForm}>
            {again ? t("Change what I reported") : t("Something is missing or bad")}
          </Button>
        </div>
      ) : (
        <form
          className="mt-3 space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            void save({
              lines: lines.map((one) => ({
                line_index: one.index,
                received_quantity: Number(entries[one.index].quantity),
                received_reason: short(one) ? entries[one.index].reason : null,
                received_note: short(one) && entries[one.index].note.trim() !== "" ? entries[one.index].note : null,
              })),
            });
          }}
        >
          {lines.map(({ line, index, due }) => (
            <div key={index} className="rounded-xl border border-line bg-surface p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 font-medium leading-snug">{lineLabel(line)}</span>
                <span className="flex shrink-0 items-center gap-2 text-sm text-ink-2">
                  <input
                    className={`${inputClass} max-w-20 text-right tabular-nums`}
                    inputMode="decimal"
                    aria-label={t("Good {name} received", { name: lineLabel(line) })}
                    value={entries[index].quantity}
                    onChange={(event) => change(index, { quantity: event.target.value.replace(/[^\d.]/g, "") })}
                  />
                  {t("of {n} {unit}", { n: amountText(due), unit: line.unit })}
                </span>
              </div>
              {short({ index, due }) && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {DELIVERY_REASONS.map((reason) => (
                    <Button
                      key={reason}
                      size="sm"
                      variant={entries[index].reason === reason ? "primary" : "secondary"}
                      aria-pressed={entries[index].reason === reason}
                      onClick={() => change(index, { reason })}
                    >
                      {t(DELIVERY_REASON_LABEL[reason])}
                    </Button>
                  ))}
                  <input
                    className={inputClass}
                    placeholder={t("Note (optional)")}
                    aria-label={t("Note (optional)")}
                    maxLength={300}
                    value={entries[index].note}
                    onChange={(event) => change(index, { note: event.target.value })}
                  />
                </div>
              )}
            </div>
          ))}
          <div className="flex gap-2 pt-1">
            <Button type="submit" disabled={busy || !complete}>
              {t("Save what arrived")}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => setEntries(null)}>
              {t("Cancel")}
            </Button>
          </div>
        </form>
      )}
      {failed && (
        <p role="alert" className="mt-2 text-sm font-medium text-danger">
          {failed}
        </p>
      )}
    </section>
  );
}
