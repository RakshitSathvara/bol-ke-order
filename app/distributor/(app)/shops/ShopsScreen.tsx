"use client";

import { useState } from "react";
import { ArrowLeftIcon, PlusIcon, StoreIcon, XIcon } from "@/components/icons";
import { AddShopForm, AskingShops, InvitedShops, asking, linked } from "@/components/ShopLinks";
import {
  Button,
  Card,
  EmptyState,
  LoadError,
  PageHeader,
  Pill,
  SectionTitle,
  Skeleton,
  detailPanelClass,
} from "@/components/ui";
import { useAutoReload, useResource } from "@/lib/client/api";
import { rupees, whenText } from "@/lib/client/format";
import type { DistributorProfile, ShopList, ShopRow } from "@/lib/distributor/types";
import { useT } from "@/lib/i18n";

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

function ShopPanel({ shop, onClose }: { shop: ShopRow; onClose: () => void }) {
  const t = useT();
  return (
    <Card as="section" className="overflow-hidden">
      <PanelHeader eyebrow={t("Shop")} title={shop.name} onClose={onClose} />
      <dl className="grid grid-cols-2 gap-4 px-4 py-5 lg:px-5">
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
        {shop.address && (
          <div className="col-span-2">
            <dt className="text-sm font-semibold text-ink-3">{t("Address")}</dt>
            <dd className="font-medium">{shop.address}</dd>
          </div>
        )}
      </dl>
    </Card>
  );
}

/**
 * The distributor's shops in three groups (Plan 04, step 6): asking to be
 * linked, yours, and the ones you asked or named. A link needs both sides'
 * yes: a shop sees your items and sends you orders only once it is yours.
 */
export function ShopsScreen() {
  const t = useT();
  const list = useResource<ShopList>("/api/distributor/shops");
  const profile = useResource<DistributorProfile>("/api/distributor/profile");
  // A shop may ask while this screen is open.
  useAutoReload(list.reload, 30_000);
  // A shop id, "new" for the add form, or null for nothing open.
  const [open, setOpen] = useState<string | null>(null);
  const demo = profile.data?.demo ?? false;
  const data = list.data;
  const yours = data ? linked(data) : [];
  const current = open && open !== "new" ? (yours.find((shop) => shop.id === open) ?? null) : null;

  return (
    <>
      <PageHeader
        title={t("Shops")}
        subtitle={t("The shops that order from you.")}
        actions={
          <Button onClick={() => setOpen("new")} disabled={demo}>
            <PlusIcon size={18} />
            {t("Add shop")}
          </Button>
        }
      />
      {demo && <p className="-mt-3 mb-5 text-sm text-ink-3">{t("Sign in to add your shops.")}</p>}

      {list.error && !data ? (
        <LoadError onRetry={list.reload} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
          <div className="space-y-6">
            {data && asking(data).length > 0 && (
              <section>
                <SectionTitle aside={<Pill tone="warn">{asking(data).length}</Pill>}>{t("Asking to order from you")}</SectionTitle>
                <AskingShops shops={asking(data)} onAnswered={(next) => list.setData(next)} />
              </section>
            )}

            <section>
              <SectionTitle>{t("Your shops")}</SectionTitle>
              <Card className="overflow-hidden">
                {list.loading ? (
                  <div className="space-y-3 p-4">
                    <Skeleton className="h-14" />
                    <Skeleton className="h-14" />
                  </div>
                ) : yours.length === 0 ? (
                  <EmptyState
                    icon={<StoreIcon size={26} />}
                    title={t("No shops yet")}
                    body={t("Add the shops that order from you.")}
                  />
                ) : (
                  <ul>
                    {yours.map((shop) => {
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
                                {shop.last_order_at
                                  ? t("last order {when}", { when: whenText(shop.last_order_at, t.lang) })
                                  : t("no orders yet")}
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
            </section>

            {data && (data.invites.length > 0 || data.shops.length > yours.length + asking(data).length) && (
              <section>
                <SectionTitle>{t("Invited")}</SectionTitle>
                <Card className="overflow-hidden">
                  <InvitedShops list={data} />
                </Card>
              </section>
            )}
          </div>

          {open === "new" ? (
            <div className={detailPanelClass}>
              <Card className="overflow-hidden">
                <PanelHeader eyebrow={t("New shop")} title={t("Add a shop")} onClose={() => setOpen(null)} />
                <div className="px-4 py-5 lg:px-5">
                  <AddShopForm onAdded={(next) => list.setData(next)} />
                </div>
              </Card>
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
                body={t("See what a shop has ordered.")}
              />
            </Card>
          )}
        </div>
      )}
    </>
  );
}
