import { NextResponse } from "next/server";
import { OrderError } from "./errors";

export const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STATUS: Record<OrderError["code"], number> = {
  not_found: 404,
  not_draft: 409,
  not_ready: 409,
  not_allowed: 409,
  invalid_lines: 400,
  invalid_line: 400,
  server: 500,
};

/** Turns an OrderError into a short-coded JSON response. */
export function orderErrorResponse(error: unknown): NextResponse {
  const code = error instanceof OrderError ? error.code : "server";
  if (code === "server") console.error("orders: request failed");
  return NextResponse.json({ error: code }, { status: STATUS[code] });
}
