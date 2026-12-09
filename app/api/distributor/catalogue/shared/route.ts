import { NextResponse } from "next/server";
import { distributorScope, unauthorized } from "@/lib/auth/guard";
import { CatalogueError, copyToCatalogue, sharedList } from "@/lib/catalogue/shared";
import type { DistributorProduct } from "@/lib/catalogue/types";
import type { DistributorScope } from "@/lib/distributor/store";
import { readJson } from "@/lib/shop/http";

export const maxDuration = 20;

async function products(scope: DistributorScope): Promise<DistributorProduct[]> {
  const { products: list, rows } = await sharedList();
  const own = new Set(rows.filter((row) => row.distributor_id === scope.distributorId).map((row) => row.product_key));
  return list.map((product) => ({ ...product, stocked: own.has(product.product_key) }));
}

function failure(error: unknown): NextResponse {
  if (!(error instanceof CatalogueError)) console.error("catalogue: shared list request failed");
  return NextResponse.json({ error: "server" }, { status: 500 });
}

/**
 * GET /api/distributor/catalogue/shared -> { products }
 * The shared list (Plan 04, step 8): every product in the catalogues, by
 * shelf, with whether this distributor stocks it. No one's price or item code.
 */
export async function GET() {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  try {
    return NextResponse.json({ products: await products(scope) });
  } catch (error) {
    return failure(error);
  }
}

/**
 * POST /api/distributor/catalogue/shared { product_keys } -> { added, products }
 * Each tick becomes this distributor's own row, with no price yet: the
 * Catalogue screen marks it "price not set" until one is typed.
 */
export async function POST(request: Request) {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  const body = (await readJson(request)) as { product_keys?: unknown } | null;
  const keys = body?.product_keys;
  if (!Array.isArray(keys) || keys.length === 0 || keys.length > 1000 || !keys.every((key) => typeof key === "string" && key.length <= 60)) {
    return NextResponse.json({ error: "invalid_field", field: "product_keys" }, { status: 400 });
  }
  try {
    const added = await copyToCatalogue(scope.distributorId, keys as string[]);
    return NextResponse.json({ added, products: await products(scope) });
  } catch (error) {
    return failure(error);
  }
}
