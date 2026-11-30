import { describe, expect, it, vi } from "vitest";
import { sendUtterance } from "@/lib/client/sendUtterance";

const audio = new Blob([new Uint8Array(64)], { type: "audio/webm" });
const ORDER_ID = "00000000-0000-4000-8000-000000000003";
const body = {
  transcript: "दो carton",
  language_code: "hi-IN",
  language_probability: 0.9,
  heard_as: "hi-IN",
  utterance_id: "u1",
};

function sequence(...responses: Array<Response | Error>) {
  const queue = [...responses];
  return vi.fn<typeof fetch>(async () => {
    const next = queue.shift();
    if (!next) throw new Error("unexpected extra call");
    if (next instanceof Error) throw next;
    return next;
  });
}

describe("sendUtterance", () => {
  it("posts the clip, order id and duration", async () => {
    const fetchImpl = sequence(Response.json(body));
    const result = await sendUtterance(audio, ORDER_ID, 3400, fetchImpl);
    expect(result).toEqual({ ok: true, data: body });

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("/api/store/stt");
    const form = init?.body as FormData;
    expect(form.get("order_id")).toBe(ORDER_ID);
    expect(form.get("duration_ms")).toBe("3400");
    expect(form.get("audio")).toBeInstanceOf(Blob);
  });

  it("retries once after a server error or a network failure", async () => {
    const afterTimeout = sequence(Response.json({ error: "timeout" }, { status: 504 }), Response.json(body));
    expect((await sendUtterance(audio, ORDER_ID, 1, afterTimeout)).ok).toBe(true);
    expect(afterTimeout).toHaveBeenCalledTimes(2);

    const afterDrop = sequence(new TypeError("offline"), Response.json(body));
    expect((await sendUtterance(audio, ORDER_ID, 1, afterDrop)).ok).toBe(true);
  });

  it("reports that voice is off on this server, without retrying", async () => {
    const fetchImpl = sequence(Response.json({ error: "speech_not_configured" }, { status: 503 }));
    expect(await sendUtterance(audio, ORDER_ID, 1, fetchImpl)).toEqual({ ok: false, reason: "not_configured" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("reports a refused speech key or one out of credit, without retrying", async () => {
    const refused = sequence(Response.json({ error: "key" }, { status: 503 }));
    expect(await sendUtterance(audio, ORDER_ID, 1, refused)).toEqual({ ok: false, reason: "key_rejected" });
    expect(refused).toHaveBeenCalledTimes(1);

    const spent = sequence(Response.json({ error: "credit" }, { status: 503 }));
    expect(await sendUtterance(audio, ORDER_ID, 1, spent)).toEqual({ ok: false, reason: "no_credit" });
    expect(spent).toHaveBeenCalledTimes(1);
  });

  it("gives up after the second failure", async () => {
    const fetchImpl = sequence(
      Response.json({ error: "vendor" }, { status: 502 }),
      Response.json({ error: "vendor" }, { status: 502 }),
    );
    expect(await sendUtterance(audio, ORDER_ID, 1, fetchImpl)).toEqual({ ok: false, reason: "failed" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("says the server could not be reached when both tries get no answer", async () => {
    const fetchImpl = sequence(new TypeError("offline"), new TypeError("offline"));
    expect(await sendUtterance(audio, ORDER_ID, 1, fetchImpl)).toEqual({ ok: false, reason: "offline" });

    const thenServerError = sequence(new TypeError("offline"), Response.json({ error: "vendor" }, { status: 502 }));
    expect(await sendUtterance(audio, ORDER_ID, 1, thenServerError)).toEqual({ ok: false, reason: "failed" });
  });

  it("does not retry a rejected clip or a missing passcode", async () => {
    const rejected = sequence(Response.json({ error: "no_speech" }, { status: 422 }));
    expect(await sendUtterance(audio, ORDER_ID, 1, rejected)).toEqual({ ok: false, reason: "failed" });
    expect(rejected).toHaveBeenCalledTimes(1);

    const loggedOut = sequence(Response.json({ error: "unauthorized" }, { status: 401 }));
    expect(await sendUtterance(audio, ORDER_ID, 1, loggedOut)).toEqual({ ok: false, reason: "unauthorized" });
  });
});
