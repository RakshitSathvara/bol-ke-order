"use client";

import { useState } from "react";
import { send, useResource } from "@/lib/client/api";
import type { DistributorProduct } from "@/lib/catalogue/types";
import { useT } from "@/lib/i18n";
import { ProductPicker } from "./ProductPicker";
import { LoadError, Skeleton } from "./ui";

/**
 * The distributor's catalogue from the shared list (Plan 04, step 8): tick
 * the products you stock, by shelf. Each becomes your own row with no price
 * yet. The distributor's setup and its Catalogue screen both show it.
 */
export function SharedCataloguePicker({
  saveLabel,
  onAdded,
}: {
  saveLabel: string;
  /** After a save: how many rows were added. */
  onAdded: (added: number) => void;
}) {
  const t = useT();
  const shared = useResource<{ products: DistributorProduct[] }>("/api/distributor/catalogue/shared");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save(keys: string[]) {
    const fresh = keys.filter((key) => shared.data?.products.some((product) => product.product_key === key && !product.stocked));
    if (fresh.length === 0) {
      onAdded(0);
      return;
    }
    setBusy(true);
    setFailed(false);
    const result = await send<{ added: number; products: DistributorProduct[] }>("POST", "/api/distributor/catalogue/shared", {
      product_keys: fresh,
    });
    setBusy(false);
    if (result.ok) {
      shared.setData({ products: result.data.products });
      onAdded(result.data.added);
    } else setFailed(true);
  }

  if (shared.error && !shared.data) return <LoadError onRetry={shared.reload} />;
  if (!shared.data) return <Skeleton className="h-96" />;
  return (
    <>
      {failed && (
        <p role="alert" className="mb-3 text-sm font-medium text-danger">
          {t("Could not save. Please try again.")}
        </p>
      )}
      <ProductPicker
        items={shared.data.products.map((product) => ({ ...product, locked: product.stocked }))}
        initial={[]}
        saveLabel={saveLabel}
        busy={busy}
        onSave={(keys) => void save(keys)}
      />
    </>
  );
}
