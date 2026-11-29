import { describe, expect, it, vi } from "vitest";
import { parseUtterance } from "@/lib/client/parseUtterance";

const ORDER_ID = "00000000-0000-4000-8000-000000000003";
const answer = (response: Response | Error) =>
  vi.fn<typeof fetch>(async () => {
    if (response instanceof Error) throw response;
    return response;
  });

describe("parseUtterance", () => {
  it("returns the routed order, with the items left off as not available", async () => {
    const routed = { lines: [], clarifications: [], removes_line_indexes: [], unavailable: ["Urad Dal"] };
    expect(await parseUtterance(ORDER_ID, "u1", answer(Response.json(routed)))).toEqual({ ok: true, data: routed });
  });

  it("names the Claude key's trouble: not set, refused, or out of credit", async () => {
    const reasonFor = async (error: string) => {
      const result = await parseUtterance(ORDER_ID, "u1", answer(Response.json({ error }, { status: 503 })));
      return result.ok ? null : result.reason;
    };
    expect(await reasonFor("parser_not_configured")).toBe("not_configured");
    expect(await reasonFor("key")).toBe("key_rejected");
    expect(await reasonFor("credit")).toBe("no_credit");
    expect(await reasonFor("vendor")).toBe("failed");
  });

  it("tells a server that could not be reached from one that failed", async () => {
    expect(await parseUtterance(ORDER_ID, "u1", answer(new TypeError("offline")))).toEqual({
      ok: false,
      reason: "offline",
    });
    expect(await parseUtterance(ORDER_ID, "u1", answer(Response.json({ error: "server" }, { status: 500 })))).toEqual({
      ok: false,
      reason: "failed",
    });
  });
});
