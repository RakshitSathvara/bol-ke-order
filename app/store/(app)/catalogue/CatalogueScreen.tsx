"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeftIcon, BoxIcon, PlusIcon, SearchIcon, XIcon } from "@/components/icons";
import {
  Button,
  Card,
  EmptyState,
  LoadError,
  PageHeader,
  Pill,
  Skeleton,
  inputClass,
} from "@/components/ui";
import { ShopItemsPicker } from "@/components/ShopItemsPicker";
import { productLabel, type ShopProduct } from "@/lib/catalogue/types";
import { send, useResource } from "@/lib/client/api";
import { rupees } from "@/lib/client/format";
import type { CatalogueRow, ShopInfo } from "@/lib/shop/types";
import { useT } from "@/lib/i18n";

const PAGE = 60;

const labelOf = (item: CatalogueRow) =>
  [item.name, item.variant, item.pack_size].filter(Boolean).join(" ");
const ownWords = (item: CatalogueRow) => item.aliases.filter((alias) => alias.own);

function ItemPanel({
  item,
  onClose,
  onSaved,
}: {
  item: CatalogueRow;
  onClose: () => void;
  onSaved: (next: CatalogueRow) => void;
}) {
  const t = useT();
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  async function run(
    request: ReturnType<typeof send<{ item: CatalogueRow }>>,
    done: string,
  ): Promise<boolean> {
    setBusy(true);
    setMessage(null);
    const result = await request;
    setBusy(false);
    if (result.ok) {
      onSaved(result.data.item);
      setMessage({ tone: "ok", text: done });
      return true;
    }
    setMessage({
      tone: "bad",
      text:
        result.field === "alias"
          ? t("शब्द 2 से 60 अक्षर का होना चाहिए")
          : t("Save नहीं हुआ, फिर कोशिश कीजिये"),
    });
    return false;
  }

  async function addWord(event: FormEvent) {
    event.preventDefault();
    const ok = await run(
      send("POST", `/api/store/catalogue/${item.id}/aliases`, { alias: word }),
      t("शब्द जुड़ गया"),
    );
    if (ok) setWord("");
  }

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
          <p className="text-sm font-semibold text-ink-3">{item.brand ?? t("खुला माल")}</p>
          <h2 className="text-xl font-bold leading-snug">{labelOf(item)}</h2>
          {!item.in_stock && (
            <p className="mt-1">
              <Pill tone="danger">{t("Out of stock")}</Pill>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("बंद कीजिये")}
          className="hidden h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-3 hover:bg-line/60 lg:grid"
        >
          <XIcon size={18} />
        </button>
      </div>

      <dl className="grid grid-cols-2 gap-4 border-b border-line px-4 py-5 lg:px-5">
        <div>
          <dt className="text-sm font-semibold text-ink-3">{t("MRP")}</dt>
          <dd className="text-xl font-bold tabular-nums">
            {rupees(item.mrp)} <span className="text-sm font-medium text-ink-3">/ {item.unit}</span>
          </dd>
        </div>
        <div>
          <dt className="text-sm font-semibold text-ink-3">{t("1 carton में")}</dt>
          <dd className="text-xl font-bold tabular-nums">
            {item.case_size ?? "—"}{" "}
            {item.case_size && <span className="text-sm font-medium text-ink-3">{item.unit}</span>}
          </dd>
        </div>
        <p className="col-span-2 text-sm text-ink-3">{t("दाम और carton की गिनती distributor तय करते हैं।")}</p>
      </dl>

      <div className="px-4 py-5 lg:px-5">
        <h3 className="font-bold">{t("इसे क्या-क्या बोलते हैं")}</h3>
        <p className="mt-0.5 text-sm text-ink-2">
          {t("जो नाम आप बोलते हैं वह यहाँ जोड़ दीजिये, app अगली बार उसी से पहचान लेगा।")}
        </p>

        <ul className="mt-3 flex flex-wrap gap-2">
          {item.aliases
            .filter((alias) => alias.own)
            .map((alias) => (
              <li
                key={alias.id}
                className="flex items-center gap-1 rounded-full bg-brand-soft py-1 pl-3 pr-1 text-sm font-semibold text-brand-strong"
              >
                {alias.alias}
                <button
                  type="button"
                  disabled={busy}
                  aria-label={t("“{word}” हटाइये", { word: alias.alias })}
                  onClick={() => run(send("DELETE", `/api/store/aliases/${alias.id}`), t("शब्द हट गया"))}
                  className="grid h-7 w-7 place-items-center rounded-full hover:bg-brand/15"
                >
                  <XIcon size={14} />
                </button>
              </li>
            ))}
          {item.aliases
            .filter((alias) => !alias.own)
            .map((alias) => (
              <li key={alias.id} className="rounded-full bg-line/70 px-3 py-1.5 text-sm text-ink-2">
                {alias.alias}
              </li>
            ))}
        </ul>
        <p className="mt-2 text-sm text-ink-3">
          {t("हरे शब्द सिर्फ़ आपकी दुकान के हैं (जोड़े हुए या जवाब से सीखे हुए)। बाकी सबके लिए हैं।")}
        </p>

        <form onSubmit={addWord} className="mt-4 flex gap-2">
          <input
            className={inputClass}
            value={word}
            onChange={(event) => setWord(event.target.value)}
            placeholder={t("जैसे “सर्फ छोटा”")}
            aria-label={t("नया शब्द")}
            maxLength={60}
          />
          <Button type="submit" variant="secondary" disabled={busy || word.trim().length < 2}>
            <PlusIcon size={18} />
            {t("जोड़िये")}
          </Button>
        </form>

        {message && (
          <p
            role="status"
            className={`mt-3 text-sm font-semibold ${message.tone === "ok" ? "text-brand" : "text-danger"}`}
          >
            {message.text}
          </p>
        )}
      </div>
    </Card>
  );
}

export function CatalogueScreen() {
  const t = useT();
  const catalogue = useResource<{ items: CatalogueRow[] }>("/api/store/catalogue");
  // Both distributors' rows are listed; a product they share appears once for each.
  const shop = useResource<ShopInfo>("/api/store/shop");
  const distributorName = useMemo(
    () => new Map((shop.data?.distributors ?? []).map((distributor) => [distributor.id, distributor.name])),
    [shop.data],
  );
  const [query, setQuery] = useState("");
  const [brand, setBrand] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [selected, setSelected] = useState<string | null>(null);
  // The groceries the shop picked (Plan 04, step 9): a "my items" filter, and the picker itself.
  const picks = useResource<{ products: ShopProduct[] }>("/api/store/items");
  const picked = useMemo(
    () => new Set((picks.data?.products ?? []).filter((product) => product.picked).map((product) => product.product_key)),
    [picks.data],
  );
  const missing = (picks.data?.products ?? []).filter((product) => product.picked && !product.available);
  const [mine, setMine] = useState(false);
  const [choosing, setChoosing] = useState(false);

  const items = useMemo(() => catalogue.data?.items ?? [], [catalogue.data]);
  const brands = useMemo(
    () => [...new Set(items.map((item) => item.brand).filter((name): name is string => !!name))].sort(),
    [items],
  );
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((item) => {
      if (brand && item.brand !== brand) return false;
      if (mine && !(item.product_key && picked.has(item.product_key))) return false;
      if (words.length === 0) return true;
      const haystack = `${item.brand ?? ""} ${labelOf(item)} ${item.aliases
        .map((alias) => alias.alias)
        .join(" ")}`.toLowerCase();
      return words.every((word) => haystack.includes(word));
    });
  }, [items, query, brand, mine, picked]);
  const current = items.find((item) => item.id === selected) ?? null;

  function replaceItem(next: CatalogueRow) {
    catalogue.setData((data) =>
      data ? { items: data.items.map((item) => (item.id === next.id ? next : item)) } : data,
    );
  }

  return (
    <>
      <PageHeader
        title={t("Catalogue")}
        subtitle={
          catalogue.data
            ? t("{n} items। दाम देखिये और अपने बोलने के शब्द सिखाइये।", { n: items.length })
            : t("Distributor का पूरा माल।")
        }
        actions={
          shop.data && !shop.data.demo ? (
            <Button
              variant="secondary"
              onClick={() => {
                setChoosing(true);
                setSelected(null);
              }}
            >
              {t("Choose my items")}
            </Button>
          ) : undefined
        }
      />

      <div className="mb-4 flex flex-wrap gap-3">
        <label className="relative min-w-0 flex-1 basis-64">
          <span className="sr-only">{t("Item खोजिये")}</span>
          <SearchIcon
            size={18}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3"
          />
          <input
            type="search"
            className={`${inputClass} pl-10`}
            placeholder={t("नाम, brand या बोलने का शब्द")}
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
            <option value="">{t("सारे brand")}</option>
            {brands.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {picked.size > 0 && (
          <button
            type="button"
            aria-pressed={mine}
            onClick={() => {
              setMine((current) => !current);
              setLimit(PAGE);
            }}
            className={`min-h-11 rounded-xl border px-4 text-[15px] font-semibold transition-colors ${
              mine ? "border-brand bg-brand-soft text-brand-strong" : "border-line-strong bg-surface text-ink-2 hover:bg-surface-2"
            }`}
          >
            {t("My items ({n})", { n: picked.size })}
          </button>
        )}
      </div>
      {missing.length > 0 && (
        <p className="-mt-1 mb-4 rounded-xl border border-warn-line bg-warn-soft px-3.5 py-2.5 text-sm font-medium text-warn">
          {t("You picked these, but none of your distributors stocks them: {names}", {
            names: missing.map((product) => productLabel(product)).join(", "),
          })}
        </p>
      )}

      {catalogue.error && !catalogue.data ? (
        <LoadError onRetry={catalogue.reload} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
          {/* Columns follow the list's own width, since it shares the screen with the panel. */}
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
                title={t("कुछ नहीं मिला")}
                body={t("दूसरा नाम लिख कर देखिये, या brand हटा दीजिये।")}
              />
            ) : (
              <>
                <div className="hidden grid-cols-[minmax(0,1fr)_90px_90px_110px] gap-4 border-b border-line bg-surface-2 px-5 py-2.5 text-[13px] font-bold uppercase tracking-wider text-ink-3 @2xl:grid">
                  <span>{t("Item")}</span>
                  <span className="text-right">{t("MRP")}</span>
                  <span className="text-right">{t("Carton में")}</span>
                  <span className="text-right">{t("अपने शब्द")}</span>
                </div>
                <ul>
                  {shown.slice(0, limit).map((item) => {
                    const active = item.id === selected;
                    const own = ownWords(item).length;
                    return (
                      <li key={item.id} className="border-b border-line last:border-b-0">
                        <button
                          type="button"
                          onClick={() => setSelected(item.id)}
                          aria-current={active ? "true" : undefined}
                          className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-3 text-left transition-colors @2xl:grid-cols-[minmax(0,1fr)_90px_90px_110px] @2xl:px-5 ${
                            active ? "bg-brand-soft/60" : "hover:bg-surface-2"
                          }`}
                        >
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
                              {item.brand ?? t("खुला माल")}
                              {distributorName.has(item.distributor_id)
                                ? ` · ${distributorName.get(item.distributor_id)}`
                                : ""}
                              <span className="@2xl:hidden">
                                {item.case_size ? ` · ${t("carton में {n}", { n: item.case_size })}` : ""}
                                {own > 0 ? ` · ${t("{n} अपने शब्द", { n: own })}` : ""}
                              </span>
                            </span>
                          </span>
                          <span className="text-right font-semibold tabular-nums">
                            {rupees(item.mrp)}
                            <span className="block text-xs font-normal text-ink-3 @2xl:hidden">/{item.unit}</span>
                          </span>
                          <span className="hidden text-right tabular-nums text-ink-2 @2xl:block">
                            {item.case_size ?? "—"}
                          </span>
                          <span className="hidden justify-self-end @2xl:block">
                            {own > 0 ? <Pill tone="brand">{own}</Pill> : <span className="text-ink-3">—</span>}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {shown.length > limit && (
                  <div className="border-t border-line p-3 text-center">
                    <Button variant="ghost" onClick={() => setLimit(limit + PAGE)}>
                      {t("और दिखाइये ({n} बाकी)", { n: shown.length - limit })}
                    </Button>
                  </div>
                )}
              </>
            )}
          </Card>

          {choosing ? (
            <div className="fixed inset-0 z-40 overflow-y-auto bg-bg p-4 lg:sticky lg:inset-auto lg:top-9 lg:z-auto lg:overflow-visible lg:bg-transparent lg:p-0">
              <Card className="overflow-hidden">
                <div className="flex items-start gap-2 border-b border-line px-4 py-4 lg:px-5">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-xl font-bold leading-snug">{t("Choose my items")}</h2>
                    <p className="text-sm text-ink-2">
                      {t("Tick what you usually stock. The app listens for these names first. You can still order anything else.")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setChoosing(false)}
                    aria-label={t("बंद कीजिये")}
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-3 hover:bg-line/60"
                  >
                    <XIcon size={18} />
                  </button>
                </div>
                <div className="px-4 py-5 lg:px-5">
                  <ShopItemsPicker
                    showStock
                    saveLabel={t("Save कीजिये")}
                    onSaved={(products) => {
                      picks.setData({ products });
                      setChoosing(false);
                    }}
                  />
                </div>
              </Card>
            </div>
          ) : current ? (
            <div className="fixed inset-0 z-40 overflow-y-auto bg-bg p-4 lg:sticky lg:inset-auto lg:top-9 lg:z-auto lg:overflow-visible lg:bg-transparent lg:p-0">
              <ItemPanel
                key={current.id}
                item={current}
                onClose={() => setSelected(null)}
                onSaved={replaceItem}
              />
            </div>
          ) : (
            <Card className="hidden lg:block">
              <EmptyState
                icon={<BoxIcon size={26} />}
                title={t("कोई item चुनिये")}
                body={t("दाम देखने या अपने बोलने का शब्द जोड़ने के लिए item दबाइये।")}
              />
            </Card>
          )}
        </div>
      )}
    </>
  );
}
