import { NextResponse } from "next/server";
import { SetupError } from "./store";

/** Turns a setup error into a short-coded JSON response. */
export function setupErrorResponse(error: unknown): NextResponse {
  if (error instanceof SetupError && error.code === "no_shop") {
    return NextResponse.json({ error: "no_shop" }, { status: 409 });
  }
  return NextResponse.json({ error: "server" }, { status: 500 });
}
