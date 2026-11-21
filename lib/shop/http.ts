import { NextResponse } from "next/server";
import { OrderError } from "@/lib/orders/store";
import { orderErrorResponse } from "@/lib/orders/http";
import { ShopError } from "./store";

/** Turns a store error into a short-coded JSON response. */
export function shopErrorResponse(error: unknown): NextResponse {
  if (error instanceof OrderError) return orderErrorResponse(error);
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
