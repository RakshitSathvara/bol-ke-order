/**
 * Fixed ids for the demo shop and its distributors. They match supabase/seed.sql
 * and scripts/lib.mjs. A visitor with no session works as DEMO_SHOP_ID on the
 * store site, and as one of DEMO_DISTRIBUTOR_IDS on the distributor site
 * (lib/auth/guard.ts). Signing in opens your own shop or business instead.
 */
/** Sharma Traders, the shop's first distributor. */
export const DEMO_DISTRIBUTOR_ID = "00000000-0000-4000-8000-000000000001";
export const DEMO_SHOP_ID = "00000000-0000-4000-8000-000000000002";
/** Gupta Agency, the shop's second distributor. */
export const DEMO_SECOND_DISTRIBUTOR_ID = "00000000-0000-4000-8000-000000000004";
export const DEMO_ORDER_ID = "00000000-0000-4000-8000-000000000003";

/** The distributors the demo's picker can open. A signed-up distributor is never one of them. */
export const DEMO_DISTRIBUTOR_IDS: readonly string[] = [DEMO_DISTRIBUTOR_ID, DEMO_SECOND_DISTRIBUTOR_ID];

/** The distributor site's picker, kept on the device. A view setting for the demo, not a sign-in. */
export const DISTRIBUTOR_COOKIE = "bko_distributor";
