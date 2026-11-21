import { NextResponse } from "next/server";
import { distributorScope, unauthorized } from "@/lib/auth/guard";
import { getProfile, updateProfile } from "@/lib/distributor/store";
import { readJson, shopErrorResponse } from "@/lib/shop/http";
import { checkDistributorPatch } from "@/lib/shop/validate";

export const maxDuration = 10;

/** GET /api/distributor/profile -> the business and the signed-in account. */
export async function GET() {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  try {
    return NextResponse.json(await getProfile(scope));
  } catch (error) {
    return shopErrorResponse(error);
  }
}

/** PATCH /api/distributor/profile { name?, whatsapp_number? } -> the updated profile. */
export async function PATCH(request: Request) {
  const scope = await distributorScope();
  if (!scope) return unauthorized();
  const checked = checkDistributorPatch(await readJson(request));
  if (!checked.ok) {
    return NextResponse.json({ error: "invalid_field", field: checked.field }, { status: 400 });
  }
  try {
    return NextResponse.json(await updateProfile(scope, checked.value));
  } catch (error) {
    return shopErrorResponse(error);
  }
}
