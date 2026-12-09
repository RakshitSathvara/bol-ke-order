"use client";

import { useState, type FormEvent } from "react";
import { ArrowLeftIcon, PlusIcon, ShelfIcon } from "@/components/icons";
import {
  Button,
  Card,
  EmptyState,
  Field,
  LoadError,
  PageHeader,
  Pill,
  SectionTitle,
  Skeleton,
  detailPanelClass,
  inputClass,
} from "@/components/ui";
import { UNITS } from "@/domain/schema";
import { send, useResource } from "@/lib/client/api";
import { amountText, dateTime, exactRupees } from "@/lib/client/format";
import { useOnOrdersChanged } from "@/lib/client/statusWatch";
import { useT } from "@/lib/i18n";
import type { CatalogueRow } from "@/lib/shop/types";
import type { MoveReason, RemovalReason, ShopItem, StockMove } from "@/lib/stock/store";

const decimal = (text: string) => text.replace(/[^\d.]/g, "");
const isLow = (item: ShopItem) => item.counted && item.quantity <= item.low_level;

const REASONS: RemovalReason[] = ["expired", "damaged", "lost"];
const MOVE_LABEL: Record<MoveReason, string> = {
  opening: "Starting stock",
  delivery: "Delivery",
  sale: "Sold",
  expired: "Expired",
  damaged: "Damaged",
  lost: "Lost",
  count: "Counted",
  return: "Returned",
};

const ERRORS: Record<string, string> = {
  not_enough: "There are not that many in your stock.",
  unit: "The size of that box or carton is not known. Count in single pieces.",
};

/** One item: its count, its price, and everything that ever changed it. */
function ItemPanel({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const t = useT();
  const path = `/api/store/stock/${id}`;
  const detail = useResource<{ item: ShopItem; history: StockMove[] }>(path);
  const [count, setCount] = useState("");
  const [gone, setGone] = useState("");
  const [reason, setReason] = useState<RemovalReason | null>(null);
  const [price, setPrice] = useState<string | null>(null);
  const [low, setLow] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const item = detail.data?.item;

  async function save(method: "POST" | "PATCH", body: unknown) {
    setBusy(true);
    const result = await send(method, path, body);
    setBusy(false);
    setNote(result.ok ? null : t(ERRORS[result.field ?? ""] ?? "That could not be saved. Check it and try again."));
    if (!result.ok) return;
    setCount("");
    setGone("");
    setReason(null);
    setPrice(null);
    setLow(null);
    detail.reload();
    onChanged();
  }

  if (!item) {
    return (
      <Card className="p-5">
        {detail.error ? <LoadError onRetry={detail.reload} /> : <Skeleton className="h-48" />}
      </Card>
    );
  }
  const samePrice = price === null || (price === "" ? null : Number(price)) === item.selling_price;
  return (
    <Card as="section" className="overflow-hidden">
      <div className="flex items-start gap-2 border-b border-line px-4 py-4 lg:px-5">
        <button
          type="button"
          onClick={onClose}
          aria-label={t("वापस")}
          className="-ml-1.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-2 hover:bg-line/60 lg:hidden"
        >
          <ArrowLeftIcon />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold leading-snug">{item.label}</h2>
          <p className="text-[28px] font-bold tabular-nums">
            {item.counted ? amountText(item.quantity) : "?"}{" "}
            <span className="text-base font-medium text-ink-3">{item.unit}</span>
          </p>
          {isLow(item) && <Pill tone="warn">{t("Low")}</Pill>}
          {!item.counted && <Pill tone="info">{t("Not counted yet")}</Pill>}
          <p className="mt-1 text-sm text-ink-3">
            {t("Average cost {amount}", { amount: exactRupees(item.average_cost) })}
          </p>
        </div>
      </div>

      <div className="space-y-5 border-b border-line px-4 py-5 lg:px-5">
        {note && (
          <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger">
            {note}
          </p>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void save("POST", { count: Number(count) });
          }}
        >
          <div className="flex-1">
            <Field
              label={
                item.counted
                  ? t("Counted again: how many {unit}?", { unit: item.unit })
                  : t("How many {unit} are there now?", { unit: item.unit })
              }
            >
              <input
                className={inputClass}
                inputMode="decimal"
                value={count}
                onChange={(event) => setCount(decimal(event.target.value))}
              />
            </Field>
          </div>
          <Button type="submit" disabled={busy || count === ""}>
            {t("Save")}
          </Button>
        </form>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save("POST", { remove: Number(gone), reason });
          }}
        >
          <Field label={t("Take off expired, damaged or lost goods")} hint={t("It counts as a loss in the day's accounts.")}>
            <input
              className={inputClass}
              inputMode="decimal"
              placeholder={t("How many {unit}", { unit: item.unit })}
              value={gone}
              onChange={(event) => setGone(decimal(event.target.value))}
            />
          </Field>
          <div className="mt-2 flex flex-wrap gap-2">
            {REASONS.map((one) => (
              <Button
                key={one}
                size="sm"
                variant={reason === one ? "primary" : "secondary"}
                aria-pressed={reason === one}
                onClick={() => setReason(one)}
              >
                {t(MOVE_LABEL[one])}
              </Button>
            ))}
            <Button size="sm" variant="danger" type="submit" disabled={busy || !(Number(gone) > 0) || !reason}>
              {t("Take off the stock")}
            </Button>
          </div>
        </form>

        <form
          className="grid grid-cols-2 items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void save("PATCH", {
              ...(samePrice ? {} : { selling_price: price === "" ? null : Number(price) }),
              ...(low === null || low === "" ? {} : { low_level: Number(low) }),
            });
          }}
        >
          <Field label={t("Selling price (₹ per {unit})", { unit: item.unit })}>
            <input
              className={inputClass}
              inputMode="decimal"
              value={price ?? item.selling_price ?? ""}
              onChange={(event) => setPrice(decimal(event.target.value))}
            />
          </Field>
          <Field label={t("Tell me when only")}>
            <input
              className={inputClass}
              inputMode="decimal"
              value={low ?? item.low_level}
              onChange={(event) => setLow(decimal(event.target.value))}
            />
          </Field>
          <Button
            type="submit"
            variant="secondary"
            className="col-span-2"
            disabled={busy || (samePrice && (low === null || low === "" || Number(low) === item.low_level))}
          >
            {t("Save")}
          </Button>
        </form>
      </div>

      <div className="px-4 pt-4 lg:px-5">
        <SectionTitle>{t("History")}</SectionTitle>
      </div>
      <ul className="pb-2">
        {detail.data!.history.map((move) => (
          <li key={move.id} className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 last:border-b-0 lg:px-5">
            <span className="min-w-0">
              <span className="block font-medium">{t(MOVE_LABEL[move.reason])}</span>
              <span className="block text-sm text-ink-3">{dateTime(move.created_at)}</span>
            </span>
            <span className="shrink-0 text-right tabular-nums">
              <span className={`block font-semibold ${move.change < 0 ? "text-danger" : "text-brand"}`}>
                {move.change > 0 ? "+" : ""}
                {amountText(move.change)}
              </span>
              <span className="block text-sm text-ink-3">{t("{n} left", { n: amountText(move.quantity_after) })}</span>
            </span>
          </li>
        ))}
        {detail.data!.history.length === 0 && (
          <li className="px-4 pb-3 text-[15px] text-ink-3 lg:px-5">{t("Nothing has changed yet.")}</li>
        )}
      </ul>
    </Card>
  );
}

/** Starts keeping a product from an agency's catalogue, with how many there are. */
function AddItem({ have, onAdded, onClose }: { have: Set<string>; onAdded: (items: ShopItem[]) => void; onClose: () => void }) {
  const t = useT();
  const catalogue = useResource<{ items: CatalogueRow[] }>("/api/store/catalogue");
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<CatalogueRow | null>(null);
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState<string>("piece");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const label = (row: CatalogueRow) => [row.name, row.variant, row.pack_size].filter(Boolean).join(" ");
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const seen = new Set<string>();
  const found = (catalogue.data?.items ?? [])
    .filter((row) => {
      const name = label(row);
      const text = `${row.brand ?? ""} ${name} ${row.aliases.map((one) => one.alias).join(" ")}`.toLowerCase();
      // The same product from two agencies is one item in the shop.
      if (have.has(name) || seen.has(name) || !words.every((word) => text.includes(word))) return false;
      seen.add(name);
      return true;
    })
    .slice(0, 8);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!chosen) return;
    setBusy(true);
    const result = await send<{ items: ShopItem[] }>("POST", "/api/store/stock", {
      catalogue_item_id: chosen.id,
      quantity: Number(quantity),
      unit,
    });
    setBusy(false);
    if (result.ok) onAdded(result.data.items);
    else setError(t(ERRORS[result.field ?? ""] ?? "That could not be saved. Check it and try again."));
  }

  return (
    <Card as="form" onSubmit={submit} className="mb-5 space-y-3 p-4 lg:p-5">
      <h2 className="text-lg font-bold">{t("Add an item to your stock")}</h2>
      {chosen ? (
        <>
          <p className="font-semibold">{label(chosen)}</p>
          <div className="flex flex-wrap gap-2">
            <input
              className={`${inputClass} max-w-40`}
              inputMode="decimal"
              autoFocus
              aria-label={t("How many are there now?")}
              placeholder={t("How many are there now?")}
              value={quantity}
              onChange={(event) => setQuantity(decimal(event.target.value))}
            />
            <select
              className={`${inputClass} max-w-32`}
              aria-label={t("Unit")}
              value={unit}
              onChange={(event) => setUnit(event.target.value)}
            >
              {UNITS.map((one) => (
                <option key={one}>{one}</option>
              ))}
            </select>
            <Button type="submit" disabled={busy || quantity === ""}>
              {t("Save")}
            </Button>
          </div>
        </>
      ) : (
        <>
          <input
            className={inputClass}
            autoFocus
            placeholder={t("Type the item's name")}
            aria-label={t("Type the item's name")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {words.length > 0 && (
            <ul className="overflow-hidden rounded-xl border border-line">
              {found.map((row) => (
                <li key={row.id} className="border-b border-line last:border-b-0">
                  <button
                    type="button"
                    className="w-full px-3.5 py-2.5 text-left font-medium hover:bg-surface-2"
                    onClick={() => {
                      setChosen(row);
                      setUnit(row.unit);
                    }}
                  >
                    {label(row)}
                  </button>
                </li>
              ))}
              {catalogue.data && found.length === 0 && (
                <li className="px-3.5 py-2.5 text-ink-3">{t("Not in any agency's catalogue, or already in your stock.")}</li>
              )}
            </ul>
          )}
        </>
      )}
      {error && <p className="text-sm font-medium text-danger">{error}</p>}
      <Button variant="ghost" size="sm" onClick={onClose}>
        {t("Cancel")}
      </Button>
    </Card>
  );
}

export function StockScreen() {
  const t = useT();
  const list = useResource<{ items: ShopItem[] }>("/api/store/stock");
  useOnOrdersChanged(list.reload);
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const items = list.data?.items ?? [];
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = items.filter((item) => words.every((word) => `${item.brand ?? ""} ${item.label}`.toLowerCase().includes(word)));
  const low = items.filter(isLow).length;

  return (
    <>
      <PageHeader
        title={t("My stock")}
        subtitle={t("What is in your shop. {n} items are low.", { n: low })}
        actions={
          !adding && (
            <Button onClick={() => setAdding(true)}>
              <PlusIcon size={18} />
              {t("Add an item")}
            </Button>
          )
        }
      />
      {adding && (
        <AddItem
          have={new Set(items.map((item) => item.label))}
          onAdded={(next) => {
            list.setData({ items: next });
            setAdding(false);
          }}
          onClose={() => setAdding(false)}
        />
      )}
      {list.error && !list.data ? (
        <LoadError onRetry={list.reload} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start">
          <div>
            <input
              className={`${inputClass} mb-3`}
              type="search"
              placeholder={t("Search your stock")}
              aria-label={t("Search your stock")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <Card className="overflow-hidden">
              {list.loading ? (
                <div className="space-y-3 p-4">
                  <Skeleton className="h-12" />
                  <Skeleton className="h-12" />
                  <Skeleton className="h-12" />
                </div>
              ) : shown.length === 0 ? (
                <EmptyState
                  icon={<ShelfIcon size={26} />}
                  title={t("Nothing here")}
                  body={t("Add your items once with how many there are. Deliveries and bills keep the count right after that.")}
                />
              ) : (
                <ul>
                  {shown.map((item) => (
                    <li key={item.id} className="border-b border-line last:border-b-0">
                      <button
                        type="button"
                        aria-current={item.id === selected ? "true" : undefined}
                        onClick={() => setSelected(item.id)}
                        className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors lg:px-5 ${
                          item.id === selected ? "bg-brand-soft/60" : "hover:bg-surface-2"
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block font-medium leading-snug">{item.label}</span>
                          <span className="block text-sm text-ink-3">
                            {item.selling_price === null
                              ? t("No selling price")
                              : t("Sells at {price}", { price: exactRupees(item.selling_price) })}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          {item.counted && item.quantity <= 0 ? (
                            <Pill tone="danger">{t("Finished")}</Pill>
                          ) : (
                            isLow(item) && <Pill tone="warn">{t("Low")}</Pill>
                          )}
                          <span className="font-semibold tabular-nums">
                            {item.counted ? amountText(item.quantity) : "?"}{" "}
                            <span className="text-sm font-normal text-ink-3">{item.unit}</span>
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
          {selected ? (
            <div className={detailPanelClass}>
              <ItemPanel key={selected} id={selected} onClose={() => setSelected(null)} onChanged={list.reload} />
            </div>
          ) : (
            <Card className="hidden lg:block">
              <EmptyState icon={<ShelfIcon size={26} />} title={t("Choose an item")} body={t("Its count, price and history show here.")} />
            </Card>
          )}
        </div>
      )}
    </>
  );
}
