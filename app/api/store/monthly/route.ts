import { listMonthlyDrafts } from "@/lib/drafts/store";
import { storeRoute } from "@/lib/shop/api";

export const maxDuration = 15;

/** GET /api/store/monthly -> { drafts }: this month's draft for each agency, made now if they are not there. */
export const GET = storeRoute(async ({ scope }) => ({ drafts: await listMonthlyDrafts(scope) }));
