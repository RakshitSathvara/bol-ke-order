import type { Unit } from "@/domain/schema";

/**
 * One product of the shared list (Plan 04, steps 8 and 9): what it is, never
 * another distributor's price or item code.
 */
export type SharedProduct = {
  product_key: string;
  brand: string | null;
  name: string;
  variant: string | null;
  pack_size: string | null;
  unit: Unit;
  case_size: number | null;
  category: string | null;
};

/** The distributor's picker: whether its own catalogue already has the product. */
export type DistributorProduct = SharedProduct & { stocked: boolean };

/** The shop's picker: whether it picked the product, and whether a distributor of its stocks it. */
export type ShopProduct = SharedProduct & { picked: boolean; available: boolean };

export const productLabel = (product: Pick<SharedProduct, "name" | "variant" | "pack_size">) =>
  [product.name, product.variant, product.pack_size].filter(Boolean).join(" ");
