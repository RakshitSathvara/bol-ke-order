import { NextResponse } from "next/server";
import { signedInAccount, unauthorized } from "@/lib/auth/guard";
import { setupErrorResponse } from "@/lib/setup/http";
import { saveShop, storeSetupState } from "@/lib/setup/store";
import { readJson } from "@/lib/shop/http";
import { checkShopSetup } from "@/lib/shop/validate";

export const maxDuration = 15;

/** GET /api/store/setup -> { phone, shop, done }: where the shop's first-time setup stands. */
export async function GET() {
  const account = await signedInAccount("store");
  if (!account) return unauthorized();
  try {
    return NextResponse.json(await storeSetupState(account));
  } catch (error) {
    return setupErrorResponse(error);
  }
}

/**
 * POST /api/store/setup { shop_name, address, languages, language_code } -> { phone, shop, done }
 * Screen 1, Dukaan: makes the shop on the first save and ties the account to it.
 */
export async function POST(request: Request) {
  const account = await signedInAccount("store");
  if (!account) return unauthorized();
  const checked = checkShopSetup(await readJson(request));
  if (!checked.ok) {
    return NextResponse.json({ error: "invalid_field", field: checked.field }, { status: 400 });
  }
  try {
    return NextResponse.json((await saveShop(account, checked.value)).state);
  } catch (error) {
    return setupErrorResponse(error);
  }
}
