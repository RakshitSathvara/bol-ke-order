import "server-only";
import { categoryRank } from "@/domain/categories";
import { DEMO_DISTRIBUTOR_IDS } from "@/domain/demo";
import { db } from "@/lib/db";
import type { SharedProduct } from "./types";

/**
 * The shared product list (Plan 04, step 8): one row for each product_key in
 * the catalogues. A row typed by hand has no product_key and is left out, so
 * one distributor's own items and typing mistakes do not reach everyone's
 * list. Until there is one shared products table, a product is described by
 * one of its rows: a demo distributor's if there is one, since those come
 * from domain/catalogue.csv, otherwise the oldest.
 */

export class CatalogueError extends Error {
  constructor(readonly code: "server") {
    super(code);
    this.name = "CatalogueError";
  }
}

const failed = (label: string, code?: string): never => {
  console.error(`catalogue: ${label} failed`, code ?? "");
  throw new CatalogueError("server");
};

export type KeyedRow = SharedProduct & { id: string; distributor_id: string; created_at: string };

const COLUMNS = "id, distributor_id, created_at, product_key, brand, name, variant, pack_size, unit, case_size, category";
const PAGE = 1000;

/** Every catalogue row with a product key, a page at a time (the API answers 1000 rows at most). */
export async function keyedRows(): Promise<KeyedRow[]> {
  const rows: KeyedRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db()
      .from("catalogue_items")
      .select(COLUMNS)
      .not("product_key", "is", null)
      .order("created_at")
      .range(from, from + PAGE - 1);
    if (error) failed("shared list", error.code);
    rows.push(...((data ?? []) as KeyedRow[]));
    if (!data || data.length < PAGE) return rows;
  }
}

/** The row that describes each product. Pure, so it is unit-tested. */
export function describedBy(rows: KeyedRow[]): Map<string, KeyedRow> {
  const chosen = new Map<string, KeyedRow>();
  for (const row of rows) {
    const kept = chosen.get(row.product_key);
    const isDemo = DEMO_DISTRIBUTOR_IDS.includes(row.distributor_id);
    if (!kept || (isDemo && !DEMO_DISTRIBUTOR_IDS.includes(kept.distributor_id))) chosen.set(row.product_key, row);
  }
  return chosen;
}

const byShelf = (a: SharedProduct, b: SharedProduct) =>
  categoryRank(a.category) - categoryRank(b.category) ||
  a.name.localeCompare(b.name) ||
  (a.pack_size ?? "").localeCompare(b.pack_size ?? "", undefined, { numeric: true });

/** What a product is, without whose row described it. */
export function toProduct(row: KeyedRow): SharedProduct {
  return {
    product_key: row.product_key,
    brand: row.brand,
    name: row.name,
    variant: row.variant,
    pack_size: row.pack_size,
    unit: row.unit,
    case_size: row.case_size,
    category: row.category,
  };
}

/** The shared list, by shelf, with each product's describing row and who stocks it. */
export async function sharedList(): Promise<{ products: SharedProduct[]; rows: KeyedRow[]; described: Map<string, KeyedRow> }> {
  const rows = await keyedRows();
  const described = describedBy(rows);
  const products = [...described.values()].map(toProduct).sort(byShelf);
  return { products, rows, described };
}

/**
 * Copies the picked products into one distributor's catalogue, each as its
 * own row with the same product_key, no price yet and in stock, and with the
 * spoken names that came with the catalogue (catalogue_aliases rows with no
 * shop): those names do most of the matching work. A product it already has
 * is left alone. Returns how many rows were added.
 */
export async function copyToCatalogue(distributorId: string, keys: string[]): Promise<number> {
  const { rows, described } = await sharedList();
  const own = new Set(rows.filter((row) => row.distributor_id === distributorId).map((row) => row.product_key));
  const wanted = [...new Set(keys)].filter((key) => described.has(key) && !own.has(key));
  if (wanted.length === 0) return 0;

  const sources = wanted.map((key) => described.get(key)!);
  const created = await db()
    .from("catalogue_items")
    .insert(
      sources.map((source) => ({
        distributor_id: distributorId,
        product_key: source.product_key,
        brand: source.brand,
        name: source.name,
        variant: source.variant,
        pack_size: source.pack_size,
        unit: source.unit,
        case_size: source.case_size,
        category: source.category,
        mrp: null,
        in_stock: true,
      })),
    )
    .select("id, product_key");
  if (created.error) failed("catalogue copy", created.error.code);
  const newIdOf = new Map(((created.data ?? []) as { id: string; product_key: string }[]).map((row) => [row.product_key, row.id]));

  const names = await db()
    .from("catalogue_aliases")
    .select("catalogue_item_id, alias")
    .is("shop_id", null)
    .in("catalogue_item_id", sources.map((source) => source.id));
  if (names.error) failed("alias lookup", names.error.code);
  const sourceKey = new Map(sources.map((source) => [source.id, source.product_key]));
  const copies = ((names.data ?? []) as { catalogue_item_id: string; alias: string }[])
    .map((name) => ({
      catalogue_item_id: newIdOf.get(sourceKey.get(name.catalogue_item_id) ?? ""),
      alias: name.alias,
      source: "seed",
    }))
    .filter((copy): copy is { catalogue_item_id: string; alias: string; source: string } => Boolean(copy.catalogue_item_id));
  for (let i = 0; i < copies.length; i += 500) {
    const inserted = await db().from("catalogue_aliases").insert(copies.slice(i, i + 500));
    if (inserted.error) failed("alias copy", inserted.error.code);
  }
  return sources.length;
}
