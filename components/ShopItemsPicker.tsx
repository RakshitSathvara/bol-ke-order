"use client";

import { useState } from "react";
import { send, useResource } from "@/lib/client/api";
import type { ShopProduct } from "@/lib/catalogue/types";
import { useT } from "@/lib/i18n";
import { ProductPicker } from "./ProductPicker";
import { LoadError, Skeleton } from "./ui";

/**
 * The shop's groceries from the shared list (Plan 04, step 9): optional, and
 * not a list of what it may order. Their names come first in what
 * speech-to-text listens for, and the Catalogue screen can show "my items".
 * The store's setup and its Catalogue screen both show it.
 */
export function ShopItemsPicker({
  saveLabel,
  showStock = false,
  onSaved,
}: {
  saveLabel: string;
  /** Mark a pick none of the shop's distributors stocks: not at setup, where none has said yes yet. */
  showStock?: boolean;
  onSaved: (products: ShopProduct[]) => void;
}) {
  const t = useT();
  const items = useResource<{ products: ShopProduct[] }>("/api/store/items");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save(keys: string[]) {
    setBusy(true);
    setFailed(false);
    const result = await send<{ products: ShopProduct[] }>("PUT", "/api/store/items", { product_keys: keys });
    setBusy(false);
    if (result.ok) {
      items.setData(result.data);
      onSaved(result.data.products);
    } else setFailed(true);
  }

  if (items.error && !items.data) return <LoadError onRetry={items.reload} />;
  if (!items.data) return <Skeleton className="h-96" />;
  return (
    <>
      {failed && (
        <p role="alert" className="mb-3 text-sm font-medium text-danger">
          {t("Something went wrong. Try again.")}
        </p>
      )}
      <ProductPicker
        items={items.data.products.map((product) => ({
          ...product,
          note: showStock && product.picked && !product.available ? t("None of your distributors stocks this yet") : null,
        }))}
        initial={items.data.products.filter((product) => product.picked).map((product) => product.product_key)}
        saveLabel={saveLabel}
        busy={busy}
        onSave={(keys) => void save(keys)}
      />
    </>
  );
}
