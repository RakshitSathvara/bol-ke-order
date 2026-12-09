import { NextResponse } from "next/server";
import { LinkError } from "@/lib/links/store";
import { OrderError } from "@/lib/orders/store";
import { orderErrorResponse } from "@/lib/orders/http";
import { ShopError } from "./store";

const LINK_STATUS: Record<LinkError["code"], number> = {
  not_found: 404,
  not_asked: 409,
  not_a_shop: 409,
  not_a_distributor: 409,
  server: 500,
};

/** Turns a store, order or link error into a short-coded JSON response. */
export function shopErrorResponse(error: unknown): NextResponse {
  if (error instanceof OrderError) return orderErrorResponse(error);
  if (error instanceof LinkError) {
    return NextResponse.json({ error: error.code }, { status: LINK_STATUS[error.code] });
  }
  const code = error instanceof ShopError ? error.code : "server";
  const status = code === "not_found" ? 404 : code === "conflict" ? 409 : 500;
  return NextResponse.json({ error: code }, { status });
}

/** Parses a JSON body, or returns null if it is not JSON. */
export async function readJson(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/** "accept" or "decline", the two answers to a link request. */
export function linkAnswer(body: unknown): boolean | null {
  const action = (body as { action?: unknown } | null)?.action;
  return action === "accept" ? true : action === "decline" ? false : null;
}
