import { NextResponse, connection } from "next/server";
import { signIn } from "@/lib/auth/guard";

export const maxDuration = 10;

/** GET /api/auth/status -> { sign_in }: whether this server can sign anyone in. */
export async function GET() {
  // Read at request time: the Docker image is built without the settings.
  await connection();
  return NextResponse.json({ sign_in: signIn() !== null });
}
