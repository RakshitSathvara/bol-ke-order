import "server-only";
import { NextResponse } from "next/server";
import { distributorScope, storeScope, unauthorized } from "@/lib/auth/guard";
import type { DistributorScope } from "@/lib/distributor/store";
import { UUID } from "@/lib/orders/http";
import { shopErrorResponse } from "./http";
import type { StoreScope } from "./store";

type Context = { params?: Promise<Record<string, string> | undefined> };
type Work<Scope> = (input: { scope: Scope; request: Request; id: string }) => Promise<unknown>;

/** A route handler: the scope check, the id check, and errors as short codes. */
const handler =
  <Scope>(scopeOf: () => Promise<Scope | null>, work: Work<Scope>) =>
  async (request: Request, context: Context) => {
    const scope = await scopeOf();
    if (!scope) return unauthorized();
    // A route without an id in its path has no params.
    const { id } = (await context.params) ?? {};
    if (id !== undefined && !UUID.test(id)) return NextResponse.json({ error: "invalid_id" }, { status: 400 });
    try {
      const answer = await work({ scope, request, id });
      // Most answer with data; one with its own status answers with a response.
      return answer instanceof Response ? answer : NextResponse.json(answer);
    } catch (error) {
      return shopErrorResponse(error);
    }
  };

/** For /api/store routes. */
export const storeRoute = (work: Work<StoreScope>) => handler(storeScope, work);
/** For /api/distributor routes. */
export const distributorRoute = (work: Work<DistributorScope>) => handler(distributorScope, work);

/** A JSON object from the request; an empty one when there is none. */
export async function bodyOf(request: Request): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null);
  return typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
}

export const isId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
