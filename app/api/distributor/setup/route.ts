import { NextResponse } from "next/server";
import { signedInAccount, unauthorized } from "@/lib/auth/guard";
import { setupErrorResponse } from "@/lib/setup/http";
import { distributorSetupState, saveBusiness } from "@/lib/setup/store";
import { readJson } from "@/lib/shop/http";
import { checkBusinessSetup } from "@/lib/shop/validate";

export const maxDuration = 15;

/** GET /api/distributor/setup -> { phone, business, done }. */
export async function GET() {
  const account = await signedInAccount("distributor");
  if (!account) return unauthorized();
  try {
    return NextResponse.json(await distributorSetupState(account));
  } catch (error) {
    return setupErrorResponse(error);
  }
}

/**
 * POST /api/distributor/setup { name, address, whatsapp_number } -> { phone, business, done }
 * Screen 1, Business: makes the distributor on the first save, and every shop
 * that named this number is then waiting on screen 2.
 */
export async function POST(request: Request) {
  const account = await signedInAccount("distributor");
  if (!account) return unauthorized();
  const checked = checkBusinessSetup(await readJson(request));
  if (!checked.ok) {
    return NextResponse.json({ error: "invalid_field", field: checked.field }, { status: 400 });
  }
  try {
    return NextResponse.json((await saveBusiness(account, checked.value)).state);
  } catch (error) {
    return setupErrorResponse(error);
  }
}
