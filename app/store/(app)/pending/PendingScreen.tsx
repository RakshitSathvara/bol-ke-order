"use client";

import Link from "next/link";
import { useState } from "react";
import { CartIcon, MinusIcon, PlusIcon, TrashIcon } from "@/components/icons";
import { Button, Card, EmptyState, IconButton, LoadError, PageHeader, Pill, Skeleton } from "@/components/ui";
import { send, useAutoReload, useResource } from "@/lib/client/api";
import { amountText, exactRupees, relativeDay } from "@/lib/client/format";
import { pendingChanged, useOnOrdersChanged } from "@/lib/client/statusWatch";
import type { PendingItem } from "@/lib/orders/pending";
import { useT } from "@/lib/i18n";

/** Items no agency had: each waits here until one does, and leaves once it is in a sent order. */
export function PendingScreen() {
  const t = useT();
  const list = useResource<{ items: PendingItem[] }>("/api/store/pending");
  useOnOrdersChanged(list.reload);
  useAutoReload(list.reload, 30_000);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);
  const items = list.data?.items ?? [];

  async function change(method: "PATCH" | "DELETE", item: PendingItem, body?: unknown) {
    setBusy(true);
    const result = await send<{ items: PendingItem[] }>(method, `/api/store/pending/${item.id}`, body);
    setBusy(false);
    setFailed(!result.ok);
    if (result.ok) list.setData(result.data);
    pendingChanged();
  }

  async function order(item: PendingItem, offer: PendingItem["offers"][number]) {
    setBusy(true);
    const result = await send("POST", `/api/store/pending/${item.id}`, { distributor_id: offer.distributor_id });
    setBusy(false);
    setFailed(!result.ok);
    if (result.ok) setAdded((current) => ({ ...current, [item.id]: offer.distributor_name }));
    else list.reload();
  }

  return (
    <>
      <PageHeader
        title={t("Pending orders")}
        subtitle={t("Items no agency had. You are told once when one is back in stock.")}
        actions={
          Object.keys(added).length > 0 && (
            <Link href="/store" className="text-[15px] font-semibold text-brand hover:underline">
              {t("Open the current order")}
            </Link>
          )
        }
      />
      {failed && (
        <p role="alert" className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-[15px] font-medium text-danger">
          {t("That could not be saved. Check it and try again.")}
        </p>
      )}
      {list.error && !list.data ? (
        <LoadError onRetry={list.reload} />
      ) : !list.data ? (
        <Skeleton className="h-40" />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CartIcon size={26} />}
            title={t("Nothing is waiting")}
            body={t("When you ask for an item no agency has, it is kept here.")}
          />
        </Card>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.id}>
              <Card className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[17px] font-semibold leading-snug">{item.name}</p>
                    <p className="text-sm text-ink-3">
                      {t("Asked for: {day}", { day: relativeDay(item.created_at, t.lang) })}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <IconButton
                      label={t("One less")}
                      disabled={busy || item.quantity <= 1}
                      onClick={() => change("PATCH", item, { quantity: item.quantity - 1 })}
                    >
                      <MinusIcon size={16} />
                    </IconButton>
                    <span className="min-w-20 text-center font-semibold tabular-nums">
                      {amountText(item.quantity)} {item.unit}
                    </span>
                    <IconButton
                      label={t("One more")}
                      disabled={busy}
                      onClick={() => change("PATCH", item, { quantity: item.quantity + 1 })}
                    >
                      <PlusIcon size={16} />
                    </IconButton>
                    <IconButton
                      label={t("Remove {name}", { name: item.name })}
                      disabled={busy}
                      onClick={() => change("DELETE", item)}
                    >
                      <TrashIcon size={18} />
                    </IconButton>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {added[item.id] ? (
                    <Pill tone="brand">
                      {t("On your order from {name}. It leaves this list when you send it.", { name: added[item.id] })}
                    </Pill>
                  ) : item.offers.length === 0 ? (
                    <Pill>{t("No agency has it yet")}</Pill>
                  ) : (
                    <>
                      <Pill tone="brand">{t("Back in stock")}</Pill>
                      {item.offers.map((offer) => (
                        <Button key={offer.distributor_id} size="sm" disabled={busy} onClick={() => order(item, offer)}>
                          {t("Add to order")} · {offer.distributor_name} ·{" "}
                          {offer.rate === null ? t("Rate not given") : exactRupees(offer.rate)}
                        </Button>
                      ))}
                    </>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
