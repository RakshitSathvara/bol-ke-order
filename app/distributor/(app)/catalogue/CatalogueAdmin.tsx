"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeftIcon, BoxIcon, PlusIcon, SearchIcon, XIcon } from "@/components/icons";
import { SharedCataloguePicker } from "@/components/SharedCataloguePicker";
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
import { CATEGORIES } from "@/domain/categories";
import { UNITS } from "@/domain/schema";
import { send, useResource } from "@/lib/client/api";
import { rupees } from "@/lib/client/format";
import type { CatalogueRow } from "@/lib/shop/types";
import { useT } from "@/lib/i18n";

const PAGE = 60;
const labelOf = (item: CatalogueRow) =>
  [item.name, item.variant, item.pack_size].filter(Boolean).join(" ");

const FIELD_ERRORS: Record<string, string> = {
  name: "Enter the item's name.",
  unit: "Choose how it is sold.",
  mrp: "MRP must be more than 0.",
  case_size: "Case size must be a whole number, like 24.",
  distributor_item_code: "The code is too long.",
  brand: "The brand is too long.",
  variant: "The variant is too long.",
  pack_size: "The pack size is too long.",
};

/** Add a new item (item = null) or edit an existing one. */
function ItemForm({
  item,
  onClose,
  onSaved,
}: {
  item: CatalogueRow | null;
  onClose: () => void;
  onSaved: (next: CatalogueRow, created: boolean) => void;
}) {
  const t = useT();
  const [form, setForm] = useState({
    code: item?.code ?? "",
    brand: item?.brand ?? "",
    name: item?.name ?? "",
    variant: item?.variant ?? "",
    pack: item?.pack_size ?? "",
    unit: item?.unit ?? "piece",
    mrp: item?.mrp === null || item?.mrp === undefined ? "" : String(item.mrp),
    caseSize: item?.case_size === null || item?.case_size === undefined ? "" : String(item.case_size),
    category: item?.category ?? "",
  });
  const [inStock, setInStock] = useState(item?.in_stock ?? true);
  const [busy, setBusy] = useState(false);
  const [badField, setBadField] = useState<string | null>(null);
  const [note, setNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setBadField(null);
    setNote(null);
    const body = {
      distributor_item_code: form.code,
      brand: form.brand,
      name: form.name,
      variant: form.variant,
      pack_size: form.pack,
      unit: form.unit,
      mrp: Number(form.mrp),
      case_size: form.caseSize === "" ? null : Number(form.caseSize),
      in_stock: inStock,
      category: form.category,
    };
    const result = item
      ? await send<{ item: CatalogueRow }>("PATCH", `/api/distributor/catalogue/${item.id}`, body)
      : await send<{ item: CatalogueRow }>("POST", "/api/distributor/catalogue", body);
    setBusy(false);
    if (result.ok) {
      onSaved(result.data.item, !item);
      setNote({ tone: "ok", text: item ? t("Saved") : t("Item added") });
    } else if (result.field) setBadField(result.field);
    else if (result.status === 409) setNote({ tone: "bad", text: t("That item code is already in use.") });
    else setNote({ tone: "bad", text: t("Could not save. Please try again.") });
  }

  const error = (field: string) => (badField === field ? t(FIELD_ERRORS[field] ?? "Could not save. Please try again.") : null);

  return (
    <Card as="form" onSubmit={submit} className="overflow-hidden">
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
          <p className="text-sm font-semibold text-ink-3">{item ? t("Edit item") : t("New item")}</p>
          <h2 className="text-xl font-bold leading-snug">{item ? labelOf(item) : t("Add to catalogue")}</h2>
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

      <div className="space-y-4 px-4 py-5 lg:px-5">
        <Field label={t("Item name")} error={error("name")}>
          <input className={inputClass} value={form.name} onChange={(e) => set("name")(e.target.value)} maxLength={120} required />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Brand")} error={error("brand")}>
            <input className={inputClass} value={form.brand} onChange={(e) => set("brand")(e.target.value)} maxLength={60} />
          </Field>
          <Field label={t("Variant")} error={error("variant")}>
            <input className={inputClass} value={form.variant} onChange={(e) => set("variant")(e.target.value)} maxLength={60} />
          </Field>
          <Field label={t("Pack size")} hint={t("e.g. 1 kg, 250 g")} error={error("pack_size")}>
            <input className={inputClass} value={form.pack} onChange={(e) => set("pack")(e.target.value)} maxLength={30} />
          </Field>
          <Field label={t("Sold by")} error={error("unit")}>
            <select className={inputClass} value={form.unit} onChange={(e) => set("unit")(e.target.value)}>
              {UNITS.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("MRP (₹ per {unit})", { unit: form.unit })} error={error("mrp")}>
            <input
              className={inputClass}
              inputMode="decimal"
              value={form.mrp}
              onChange={(e) => set("mrp")(e.target.value.replace(/[^\d.]/g, ""))}
              required
            />
          </Field>
          <Field label={t("Case size")} hint={`${form.unit} per carton`} error={error("case_size")}>
            <input
              className={inputClass}
              inputMode="numeric"
              value={form.caseSize}
              onChange={(e) => set("caseSize")(e.target.value.replace(/\D/g, ""))}
            />
          </Field>
        </div>
        <Field label={t("Category")} hint={t("Optional")}>
          <select className={inputClass} value={form.category} onChange={(e) => set("category")(e.target.value)}>
            <option value="">—</option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {t(category)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("Your item code")} hint={t("As it appears in your billing software")} error={error("distributor_item_code")}>
          <input className={inputClass} value={form.code} onChange={(e) => set("code")(e.target.value)} maxLength={40} />
        </Field>
        <label className="flex items-start gap-3 rounded-xl border border-line px-3.5 py-3">
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 shrink-0 accent-brand"
            checked={inStock}
            onChange={(event) => setInStock(event.target.checked)}
          />
          <span>
            <span className="block font-semibold">{t("In stock")}</span>
            <span className="block text-sm text-ink-3">
              {t("Untick it when you run out: shops are told the item is not available.")}
            </span>
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy || form.name.trim() === "" || form.mrp === ""}>
            {item ? t("Save changes") : t("Add item")}
          </Button>
          {note && (
            <span role="status" className={`text-sm font-semibold ${note.tone === "ok" ? "text-brand" : "text-danger"}`}>
              {note.text}
            </span>
          )}
        </div>
      </div>
    </Card>
  );
}

export function CatalogueAdmin() {
  const t = useT();
  const catalogue = useResource<{ items: CatalogueRow[] }>("/api/distributor/catalogue");
  const [query, setQuery] = useState("");
  const [brand, setBrand] = useState("");
  const [limit, setLimit] = useState(PAGE);
  // An item id, "new" for the add form, "shared" for the shared list, or null for nothing open.
  const [open, setOpen] = useState<string | null>(null);
  const [added, setAdded] = useState<number | null>(null);

  const items = useMemo(() => catalogue.data?.items ?? [], [catalogue.data]);
  const brands = useMemo(
    () => [...new Set(items.map((item) => item.brand).filter((name): name is string => !!name))].sort(),
    [items],
  );
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((item) => {
      if (brand && item.brand !== brand) return false;
      if (words.length === 0) return true;
      const haystack = `${item.code ?? ""} ${item.brand ?? ""} ${labelOf(item)}`.toLowerCase();
      return words.every((word) => haystack.includes(word));
    });
  }, [items, query, brand]);
  const current = open && open !== "new" ? (items.find((item) => item.id === open) ?? null) : null;

  function saved(next: CatalogueRow, created: boolean) {
    catalogue.setData((data) =>
      data
        ? {
            items: created
              ? [next, ...data.items]
              : data.items.map((item) => (item.id === next.id ? next : item)),
          }
        : data,
    );
    if (created) setOpen(next.id);
  }

  return (
    <>
      <PageHeader
        title={t("Catalogue")}
        subtitle={
          catalogue.data
            ? t("{n} items. Shops order from this list, at these prices.", { n: items.length })
            : t("Your items and prices.")
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => setOpen("shared")}>
              <BoxIcon size={18} />
              {t("Add from the shared list")}
            </Button>
            <Button onClick={() => setOpen("new")}>
              <PlusIcon size={18} />
              {t("Add item")}
            </Button>
          </>
        }
      />
      {added !== null && (
        <p role="status" className="-mt-3 mb-4 text-sm font-semibold text-brand">
          {added === 0 ? t("Nothing new was added.") : t("{n} items added. Set a price on each one marked “Price not set”.", { n: added })}
        </p>
      )}

      <div className="mb-4 flex flex-wrap gap-3">
        <label className="relative min-w-0 flex-1 basis-64">
          <span className="sr-only">{t("Search items")}</span>
          <SearchIcon size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            className={`${inputClass} pl-10`}
            placeholder={t("Search by name, brand or code")}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setLimit(PAGE);
            }}
          />
        </label>
        <label className="basis-48">
          <span className="sr-only">{t("Brand")}</span>
          <select
            className={inputClass}
            value={brand}
            onChange={(event) => {
              setBrand(event.target.value);
              setLimit(PAGE);
            }}
          >
            <option value="">{t("All brands")}</option>
            {brands.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {catalogue.error && !catalogue.data ? (
        <LoadError onRetry={catalogue.reload} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
          <Card className="@container overflow-hidden">
            {catalogue.loading ? (
              <div className="space-y-3 p-4">
                {[0, 1, 2, 3, 4, 5].map((key) => (
                  <Skeleton key={key} className="h-12" />
                ))}
              </div>
            ) : shown.length === 0 ? (
              <EmptyState
                icon={<BoxIcon size={26} />}
                title={t("No items found")}
                body={t("Try another name, or clear the brand filter.")}
              />
            ) : (
              <>
                <div className="hidden grid-cols-[90px_minmax(0,1fr)_80px_80px_70px] gap-4 border-b border-line bg-surface-2 px-5 py-2.5 text-[13px] font-bold uppercase tracking-wider text-ink-3 @2xl:grid">
                  <span>{t("Code")}</span>
                  <span>{t("Item")}</span>
                  <span>{t("Sold by")}</span>
                  <span className="text-right">{t("MRP")}</span>
                  <span className="text-right">{t("Case")}</span>
                </div>
                <ul>
                  {shown.slice(0, limit).map((item) => {
                    const active = item.id === open;
                    return (
                      <li key={item.id} className="border-b border-line last:border-b-0">
                        <button
                          type="button"
                          onClick={() => setOpen(item.id)}
                          aria-current={active ? "true" : undefined}
                          className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-3 text-left transition-colors @2xl:grid-cols-[90px_minmax(0,1fr)_80px_80px_70px] @2xl:px-5 ${
                            active ? "bg-brand-soft/60" : "hover:bg-surface-2"
                          }`}
                        >
                          <span className="hidden text-sm tabular-nums text-ink-3 @2xl:block">{item.code ?? "—"}</span>
                          <span className="min-w-0">
                            <span className="block font-medium leading-snug">
                              {labelOf(item)}
                              {!item.in_stock && (
                                <span className="ml-2 align-middle">
                                  <Pill tone="danger">{t("Out of stock")}</Pill>
                                </span>
                              )}
                            </span>
                            <span className="block truncate text-sm text-ink-3">
                              {item.brand ?? t("Loose")}
                              <span className="@2xl:hidden">
                                {item.code ? ` · ${item.code}` : ""}
                                {item.case_size ? ` · ${t("case of {n}", { n: item.case_size })}` : ""}
                              </span>
                            </span>
                          </span>
                          <span className="hidden text-sm text-ink-2 @2xl:block">{item.unit}</span>
                          <span className="text-right font-semibold tabular-nums">
                            {item.mrp === null ? (
                              <Pill tone="warn">{t("Price not set")}</Pill>
                            ) : (
                              <>
                                {rupees(item.mrp)}
                                <span className="block text-xs font-normal text-ink-3 @2xl:hidden">/{item.unit}</span>
                              </>
                            )}
                          </span>
                          <span className="hidden text-right tabular-nums text-ink-2 @2xl:block">
                            {item.case_size ?? "—"}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {shown.length > limit && (
                  <div className="border-t border-line p-3 text-center">
                    <Button variant="ghost" onClick={() => setLimit(limit + PAGE)}>
                      {t("Show more ({n} left)", { n: shown.length - limit })}
                    </Button>
                  </div>
                )}
              </>
            )}
          </Card>

          {open === "shared" ? (
            <div className={detailPanelClass}>
              <Card className="overflow-hidden">
                <div className="flex items-start gap-2 border-b border-line px-4 py-4 lg:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink-3">{t("Shared list")}</p>
                    <h2 className="text-xl font-bold leading-snug">{t("Tick the products you stock")}</h2>
                    <p className="text-sm text-ink-2">{t("Each one is added without a price: set yours before shops order it.")}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpen(null)}
                    aria-label={t("Close")}
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-3 hover:bg-line/60"
                  >
                    <XIcon size={18} />
                  </button>
                </div>
                <div className="px-4 py-5 lg:px-5">
                  <SharedCataloguePicker
                    saveLabel={t("Add to my catalogue")}
                    onAdded={(count) => {
                      setAdded(count);
                      setOpen(null);
                      catalogue.reload();
                    }}
                  />
                </div>
              </Card>
            </div>
          ) : open === "new" || current ? (
            <div className={detailPanelClass}>
              <ItemForm
                key={open}
                item={current}
                onClose={() => setOpen(null)}
                onSaved={saved}
              />
            </div>
          ) : (
            <Card className="hidden lg:block">
              <EmptyState
                icon={<BoxIcon size={26} />}
                title={t("Select an item")}
                body={t("Pick an item to change its price or case size, or add a new one.")}
              />
            </Card>
          )}
        </div>
      )}
    </>
  );
}
