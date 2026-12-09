import "server-only";
import type { Account } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { claimInvites, claimRequests } from "@/lib/links/store";
import type { BusinessSetup, ShopSetup } from "@/lib/shop/validate";
import type { SpokenLanguage } from "@/lib/stt/language";
import type { DistributorSetupState, StoreSetupState } from "./types";

/**
 * Each side's first-time setup (Plan 04, steps 5 and 6). The account exists
 * from its first sign-in; the first screen makes its shop or business and
 * ties the account to it, and finishing marks the setup done.
 */

export class SetupError extends Error {
  constructor(readonly code: "no_shop" | "server") {
    super(code);
    this.name = "SetupError";
  }
}

const failed = (label: string, code?: string): never => {
  console.error(`setup: ${label} failed`, code ?? "");
  throw new SetupError("server");
};

export async function storeSetupState(account: Account): Promise<StoreSetupState> {
  if (!account.shopId) return { phone: account.phone, shop: null, done: false };
  const { data, error } = await db()
    .from("shops")
    .select("name, address, languages, language_code, setup_done_at")
    .eq("id", account.shopId)
    .maybeSingle();
  if (error) failed("shop lookup", error.code);
  if (!data) return { phone: account.phone, shop: null, done: false };
  return {
    phone: account.phone,
    shop: {
      name: data.name,
      address: data.address,
      languages: data.languages as SpokenLanguage[],
      language_code: data.language_code as SpokenLanguage,
    },
    done: Boolean(data.setup_done_at),
  };
}

/**
 * Screen 1, Dukaan. The first save makes the shop, with the number signed in
 * with as the owner's phone, and turns any distributor's invitation for that
 * number into a request to answer on screen 2. A later save changes it.
 */
export async function saveShop(account: Account, shop: ShopSetup): Promise<{ shopId: string; state: StoreSetupState }> {
  const details = { name: shop.name, address: shop.address, languages: shop.languages, language_code: shop.language_code };
  if (account.shopId) {
    const { error } = await db().from("shops").update(details).eq("id", account.shopId);
    if (error) failed("shop update", error.code);
    return { shopId: account.shopId, state: await storeSetupState(account) };
  }

  const created = await db()
    .from("shops")
    .insert({ ...details, owner_phone: account.phone })
    .select("id")
    .single();
  if (created.error) failed("shop insert", created.error.code);
  const shopId = created.data!.id as string;
  const tied = await db()
    .from("accounts")
    .update({ shop_id: shopId, display_name: shop.name })
    .eq("id", account.id)
    .is("shop_id", null)
    .select("id");
  if (tied.error) failed("account update", tied.error.code);
  if (tied.data!.length === 0) {
    // A second tap got there first: keep its shop and drop this one.
    await db().from("shops").delete().eq("id", shopId);
    const again = await db().from("accounts").select("shop_id").eq("id", account.id).maybeSingle();
    if (again.error || !again.data?.shop_id) failed("account reread", again.error?.code);
    const settled = { ...account, shopId: again.data!.shop_id as string };
    return { shopId: settled.shopId, state: await storeSetupState(settled) };
  }
  await claimInvites(shopId, account.phone);
  const withShop = { ...account, shopId };
  return { shopId, state: await storeSetupState(withShop) };
}

/** Finishing: the order page opens from now on. Saying it twice changes nothing. */
export async function finishStoreSetup(account: Account): Promise<void> {
  if (!account.shopId) throw new SetupError("no_shop");
  const { error } = await db()
    .from("shops")
    .update({ setup_done_at: new Date().toISOString() })
    .eq("id", account.shopId)
    .is("setup_done_at", null);
  if (error) failed("shop finish", error.code);
}

export async function distributorSetupState(account: Account): Promise<DistributorSetupState> {
  if (!account.distributorId) return { phone: account.phone, business: null, done: false };
  const { data, error } = await db()
    .from("distributors")
    .select("name, address, whatsapp_number, setup_done_at")
    .eq("id", account.distributorId)
    .maybeSingle();
  if (error) failed("distributor lookup", error.code);
  if (!data) return { phone: account.phone, business: null, done: false };
  return {
    phone: account.phone,
    business: { name: data.name, address: data.address, whatsapp_number: data.whatsapp_number },
    done: Boolean(data.setup_done_at),
  };
}

/**
 * Screen 1, Business. The first save makes the distributor and turns every
 * shop that named this number into a request waiting on screen 2.
 */
export async function saveBusiness(
  account: Account,
  business: BusinessSetup,
): Promise<{ distributorId: string; state: DistributorSetupState }> {
  if (account.distributorId) {
    const { error } = await db().from("distributors").update(business).eq("id", account.distributorId);
    if (error) failed("distributor update", error.code);
    return { distributorId: account.distributorId, state: await distributorSetupState(account) };
  }

  const created = await db().from("distributors").insert(business).select("id").single();
  if (created.error) failed("distributor insert", created.error.code);
  const distributorId = created.data!.id as string;
  const tied = await db()
    .from("accounts")
    .update({ distributor_id: distributorId, display_name: business.name })
    .eq("id", account.id)
    .is("distributor_id", null)
    .select("id");
  if (tied.error) failed("account update", tied.error.code);
  if (tied.data!.length === 0) {
    await db().from("distributors").delete().eq("id", distributorId);
    const again = await db().from("accounts").select("distributor_id").eq("id", account.id).maybeSingle();
    if (again.error || !again.data?.distributor_id) failed("account reread", again.error?.code);
    const settled = { ...account, distributorId: again.data!.distributor_id as string };
    return { distributorId: settled.distributorId, state: await distributorSetupState(settled) };
  }
  await claimRequests(distributorId, account.phone);
  return { distributorId, state: await distributorSetupState({ ...account, distributorId }) };
}

export async function finishDistributorSetup(account: Account): Promise<void> {
  if (!account.distributorId) throw new SetupError("no_shop");
  const { error } = await db()
    .from("distributors")
    .update({ setup_done_at: new Date().toISOString() })
    .eq("id", account.distributorId)
    .is("setup_done_at", null);
  if (error) failed("distributor finish", error.code);
}
