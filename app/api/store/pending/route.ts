import { UNITS, type PendingInput, type Unit } from "@/domain/schema";
import { addPending, listPending } from "@/lib/orders/pending";
import { MAX_QUANTITY } from "@/lib/parse/validate";
import { bodyOf, isId, storeRoute } from "@/lib/shop/api";
import { FieldError } from "@/lib/shop/errors";

export const maxDuration = 10;

/** GET /api/store/pending -> { items }: what the shop wants and no agency had, with who has it now. */
export const GET = storeRoute(async ({ scope }) => ({
  items: await listPending(scope.shopId, scope.distributors),
}));

function checked(value: unknown): PendingInput {
  const raw = (value ?? {}) as Record<string, unknown>;
  const quantity = raw.quantity;
  if (typeof raw.name !== "string" || raw.name.trim() === "") throw new FieldError("name");
  if (typeof quantity !== "number" || !(quantity > 0) || quantity > MAX_QUANTITY) throw new FieldError("quantity");
  if (!UNITS.includes(raw.unit as Unit)) throw new FieldError("unit");
  return {
    name: raw.name,
    quantity,
    unit: raw.unit as Unit,
    catalogue_item_id: isId(raw.catalogue_item_id) ? raw.catalogue_item_id : null,
  };
}

/** POST /api/store/pending { items: PendingInput[] } -> { items }. Asking again for an item changes its quantity. */
export const POST = storeRoute(async ({ scope, request }) => {
  const { items } = await bodyOf(request);
  if (!Array.isArray(items) || items.length === 0 || items.length > 60) throw new FieldError("items");
  for (const item of items.map(checked)) await addPending(scope.shopId, item);
  return { items: await listPending(scope.shopId, scope.distributors) };
});
