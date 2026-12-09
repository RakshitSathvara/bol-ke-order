import { NextResponse } from "next/server";
import { notInDemo, storeScope, unauthorized } from "@/lib/auth/guard";
import { savePicks, shopProducts } from "@/lib/catalogue/picks";
import { readJson } from "@/lib/shop/http";

export const maxDuration = 20;

const failure = () => NextResponse.json({ error: "server" }, { status: 500 });

/**
 * GET /api/store/items -> { products }
 * The shared list, by shelf, with what this shop picked and whether one of
 * its distributors stocks each product (Plan 04, step 9).
 */
export async function GET() {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  try {
    return NextResponse.json({ products: await shopProducts(scope) });
  } catch {
    return failure();
  }
}

/** PUT /api/store/items { product_keys } -> { products }: the shop's picks, all at once. */
export async function PUT(request: Request) {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  if (scope.demo) return notInDemo();
  const body = (await readJson(request)) as { product_keys?: unknown } | null;
  const keys = body?.product_keys;
  if (!Array.isArray(keys) || keys.length > 1000 || !keys.every((key) => typeof key === "string" && key.length <= 60)) {
    return NextResponse.json({ error: "invalid_field", field: "product_keys" }, { status: 400 });
  }
  try {
    return NextResponse.json({ products: await savePicks(scope, keys as string[]) });
  } catch {
    return failure();
  }
}
