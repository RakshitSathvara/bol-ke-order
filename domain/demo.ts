/**
 * Fixed ids for the demo shop and its distributor. They match supabase/seed.sql
 * and scripts/lib.mjs. There is no sign-in: the store site works for
 * DEMO_SHOP_ID and the distributor site for DEMO_DISTRIBUTOR_ID (lib/auth/guard.ts).
 */
/** Sharma Traders, the shop's first distributor. */
export const DEMO_DISTRIBUTOR_ID = "00000000-0000-4000-8000-000000000001";
export const DEMO_SHOP_ID = "00000000-0000-4000-8000-000000000002";
/** Gupta Agency, the shop's second distributor. */
export const DEMO_SECOND_DISTRIBUTOR_ID = "00000000-0000-4000-8000-000000000004";
export const DEMO_ORDER_ID = "00000000-0000-4000-8000-000000000003";

/** The distributor site's picker, kept on the device. A view setting, not a sign-in. */
export const DISTRIBUTOR_COOKIE = "bko_distributor";
