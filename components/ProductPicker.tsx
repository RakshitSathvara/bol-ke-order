"use client";

import { useMemo, useState } from "react";
import { type SharedProduct, productLabel } from "@/lib/catalogue/types";
import { useT } from "@/lib/i18n";
import { CheckIcon, SearchIcon } from "./icons";
import { Button, inputClass } from "./ui";

/**
 * Ticks products from the shared list by shelf (Plan 04, steps 8 and 9), with
 * "select all" for each shelf and a search. The distributor's catalogue
 * picker and the shop's grocery picker both use it.
 */

export type PickerItem = SharedProduct & {
  /** Ticked and fixed: already in the distributor's catalogue. */
  locked?: boolean;
  /** A short remark under the name, such as "none of your distributors stocks this". */
  note?: string | null;
};

const OTHER = "Other";

export function ProductPicker({
  items,
  initial,
  saveLabel,
  busy,
  onSave,
}: {
  items: PickerItem[];
  initial: string[];
  saveLabel: string;
  busy: boolean;
  onSave: (keys: string[]) => void;
}) {
  const t = useT();
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(initial));
  const [query, setQuery] = useState("");

  const shelves = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const shown = items.filter((item) => {
      const text = `${item.brand ?? ""} ${productLabel(item)}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
    const grouped = new Map<string, PickerItem[]>();
    for (const item of shown) {
      const shelf = item.category ?? OTHER;
      grouped.set(shelf, [...(grouped.get(shelf) ?? []), item]);
    }
    return [...grouped.entries()];
  }, [items, query]);

  const free = (list: PickerItem[]) => list.filter((item) => !item.locked);
  const toggle = (key: string) =>
    setChosen((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const setShelf = (list: PickerItem[], on: boolean) =>
    setChosen((current) => {
      const next = new Set(current);
      for (const item of free(list)) {
        if (on) next.add(item.product_key);
        else next.delete(item.product_key);
      }
      return next;
    });
  const count = [...chosen].filter((key) => items.some((item) => item.product_key === key && !item.locked)).length;

  return (
    <div className="space-y-4">
      <label className="relative block">
        <span className="sr-only">{t("Search")}</span>
        <SearchIcon size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
        <input
          className={`${inputClass} pl-10`}
          type="search"
          placeholder={t("Search")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>

      {shelves.map(([shelf, list]) => {
        const all = free(list).length > 0 && free(list).every((item) => chosen.has(item.product_key));
        return (
          <section key={shelf} className="rounded-2xl border border-line bg-surface">
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
              <h3 className="text-[15px] font-bold">{t(shelf)}</h3>
              {free(list).length > 0 && (
                <button
                  type="button"
                  onClick={() => setShelf(list, !all)}
                  className="text-sm font-semibold text-brand underline-offset-2 hover:underline"
                >
                  {all ? t("Clear all") : t("Select all")}
                </button>
              )}
            </div>
            <ul className="divide-y divide-line">
              {list.map((item) => {
                const on = item.locked || chosen.has(item.product_key);
                return (
                  <li key={item.product_key}>
                    <label className={`flex min-h-12 items-center gap-3 px-4 py-2 ${item.locked ? "opacity-70" : "cursor-pointer"}`}>
                      <input
                        type="checkbox"
                        className="h-5 w-5 shrink-0 accent-brand"
                        checked={on}
                        disabled={item.locked}
                        onChange={() => toggle(item.product_key)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{productLabel(item)}</span>
                        {(item.note || item.locked) && (
                          <span className="block text-sm text-ink-3">
                            {item.locked ? t("Already in your catalogue") : item.note}
                          </span>
                        )}
                      </span>
                      {item.locked && <CheckIcon size={16} className="shrink-0 text-brand" />}
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      <div className="sticky bottom-3 z-10">
        <Button size="lg" className="w-full shadow-pop" disabled={busy} onClick={() => onSave([...chosen])}>
          {saveLabel}
          {count > 0 && <span className="tabular-nums">· {count}</span>}
        </Button>
      </div>
    </div>
  );
}
