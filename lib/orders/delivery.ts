import { DELIVERY_REASONS, type DeliveryReason } from "@/domain/schema";
import { money, priceOf } from "./compute";

/**
 * The arithmetic of accepting an order and of checking a delivery. Pure, so it
 * is unit-tested; the stores save what it works out.
 */

export type AcceptedLine = { line_index: number; accepted_quantity: number };

type Orderable = {
  line_index: number;
  quantity: number | null;
  unit_price: number | null;
  units_per: number | null;
};

export type Acceptance =
  | { ok: true; lines: AcceptedLine[]; total: number }
  /** "lines": a quantity is wrong. "none": nothing can be supplied, so decline instead. */
  | { ok: false; reason: "lines" | "none" };

/**
 * What the agency accepts of each line. A line it says nothing about is
 * accepted in full. It may supply less than was ordered, never more.
 */
export function acceptance(lines: Orderable[], input: unknown): Acceptance {
  const given = new Map<number, number>();
  if (input !== undefined && input !== null) {
    if (!Array.isArray(input)) return { ok: false, reason: "lines" };
    for (const value of input) {
      const raw = value as { line_index?: unknown; accepted_quantity?: unknown } | null;
      const line = lines.find((one) => one.line_index === raw?.line_index);
      const quantity = raw?.accepted_quantity;
      if (
        !line ||
        typeof quantity !== "number" ||
        !Number.isFinite(quantity) ||
        quantity < 0 ||
        quantity > (line.quantity ?? 0)
      ) {
        return { ok: false, reason: "lines" };
      }
      given.set(line.line_index, money(quantity));
    }
  }
  const accepted = lines.map((line) => ({
    line_index: line.line_index,
    accepted_quantity: given.get(line.line_index) ?? line.quantity ?? 0,
  }));
  if (accepted.every((line) => line.accepted_quantity === 0)) return { ok: false, reason: "none" };
  const total = lines.reduce(
    (sum, line, index) => sum + (priceOf(accepted[index].accepted_quantity, line.units_per, line.unit_price) ?? 0),
    0,
  );
  return { ok: true, lines: accepted, total: money(total) };
}

export type ReceivedLine = {
  line_index: number;
  received_quantity: number;
  received_reason: DeliveryReason | null;
  received_note: string | null;
};

export type DeliveryCheck =
  | { ok: true; lines: ReceivedLine[]; payable: number; disputed: number; problem: boolean }
  | { ok: false };

/**
 * What the shop says it received. Lines it says nothing about arrived in full;
 * fewer good goods than were accepted needs a reason. The shop owes for the
 * good goods; the rest is disputed until the agency agrees.
 */
export function deliveryCheck(
  lines: (Orderable & { accepted_quantity: number | null })[],
  input: unknown,
): DeliveryCheck {
  const given = new Map<number, ReceivedLine>();
  if (input !== undefined && input !== null) {
    if (!Array.isArray(input)) return { ok: false };
    for (const value of input) {
      const raw = (value ?? {}) as Record<string, unknown>;
      const line = lines.find((one) => one.line_index === raw.line_index);
      const quantity = raw.received_quantity;
      const expected = line ? (line.accepted_quantity ?? line.quantity ?? 0) : 0;
      if (
        !line ||
        typeof quantity !== "number" ||
        !Number.isFinite(quantity) ||
        quantity < 0 ||
        quantity > expected
      ) {
        return { ok: false };
      }
      const short = quantity < expected;
      if (short && !DELIVERY_REASONS.includes(raw.received_reason as DeliveryReason)) return { ok: false };
      given.set(line.line_index, {
        line_index: line.line_index,
        received_quantity: money(quantity),
        received_reason: short ? (raw.received_reason as DeliveryReason) : null,
        received_note: typeof raw.received_note === "string" ? raw.received_note.trim().slice(0, 300) || null : null,
      });
    }
  }
  let payable = 0;
  let expectedTotal = 0;
  let problem = false;
  const received = lines.map((line) => {
    const expected = line.accepted_quantity ?? line.quantity ?? 0;
    const entry = given.get(line.line_index) ?? {
      line_index: line.line_index,
      received_quantity: expected,
      received_reason: null,
      received_note: null,
    };
    if (entry.received_quantity < expected) problem = true;
    payable += priceOf(entry.received_quantity, line.units_per, line.unit_price) ?? 0;
    expectedTotal += priceOf(expected, line.units_per, line.unit_price) ?? 0;
    return entry;
  });
  return { ok: true, lines: received, payable: money(payable), disputed: money(expectedTotal - payable), problem };
}
