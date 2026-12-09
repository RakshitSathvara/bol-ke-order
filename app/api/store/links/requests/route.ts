import { NextResponse } from "next/server";
import { notInDemo, storeScope, unauthorized } from "@/lib/auth/guard";
import { requestDistributor, shopLinks } from "@/lib/links/store";
import { readJson, shopErrorResponse } from "@/lib/shop/http";
import { checkNamedDistributor } from "@/lib/shop/validate";

export const maxDuration = 10;

/**
 * POST /api/store/links/requests { name, address?, phone }
 * -> { linked, links, available, requests }
 * "Mera distributor yahan nahin hai": kept for the team and shown only to
 * this shop. Nothing is sent to that number; when it signs up as a
 * distributor, the shop is waiting on its Shops screen.
 */
export async function POST(request: Request) {
  const scope = await storeScope();
  if (!scope) return unauthorized();
  if (scope.demo) return notInDemo();
  const checked = checkNamedDistributor(await readJson(request));
  if (!checked.ok) {
    return NextResponse.json({ error: "invalid_field", field: checked.field }, { status: 400 });
  }
  try {
    const { linked } = await requestDistributor(scope.shopId, checked.value);
    return NextResponse.json({ linked, ...(await shopLinks(scope.shopId)) });
  } catch (error) {
    return shopErrorResponse(error);
  }
}
