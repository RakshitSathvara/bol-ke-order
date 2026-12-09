import "server-only";
import type { OrderView, ShortageAction } from "@/domain/schema";
import { db } from "@/lib/db";
import { OrderError } from "./errors";
import { addPending } from "./pending";
import { addToDraft, getOrder, isShort } from "./store";

/**
 * What the shop does about goods an agency could not supply in full: the
 * missing part goes on its next order, from an agency that has it, or on its
 * pending orders, or it does without. Asked once for each line.
 */
export async function settleShortage(
  shopId: string,
  orderId: string,
  lineIndex: number,
  action: ShortageAction,
  distributorId: string | null = null,
): Promise<OrderView> {
  const order = await getOrder(shopId, orderId);
  const line = order.lines[lineIndex];
  if (!line || !isShort(line)) throw new OrderError("invalid_line");
  const missing = Math.round((line.quantity! - line.accepted_quantity!) * 100) / 100;

  const offer =
    action === "next_order"
      ? line.rates?.find((rate) => rate.distributor_id === distributorId && rate.in_stock)
      : undefined;
  if (action === "next_order" && !offer) throw new OrderError("not_allowed");

  // Marked first, and only once: a second tap finds nothing to mark and adds nothing.
  const marked = await db()
    .from("order_lines")
    .update({ shortage_action: action })
    .eq("order_id", orderId)
    .eq("line_index", lineIndex)
    .is("shortage_action", null)
    .select("line_index");
  if (marked.error) throw new OrderError("server");
  if (marked.data.length === 0) throw new OrderError("invalid_line");

  if (offer) {
    await addToDraft(shopId, [{ catalogue_item_id: offer.catalogue_item_id, quantity: missing, unit: line.unit }]);
  } else if (action === "pending") {
    await addPending(shopId, {
      name: line.label ?? line.item,
      catalogue_item_id: line.catalogue_item_id,
      quantity: missing,
      unit: line.unit,
    });
  }
  return getOrder(shopId, orderId);
}
