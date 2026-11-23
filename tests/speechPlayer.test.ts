import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SpeechPlayer } from "@/lib/client/speech";

/**
 * The player runs in a browser. Here the browser's audio is replaced by a
 * stand-in that "plays" for 100 ms, so the order of events can be checked.
 */
class FakeAudio {
  static played: string[] = [];
  src = "";
  paused = true;
  duration = 1;
  currentTime = 0;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onpause: (() => void) | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  play(): Promise<void> {
    FakeAudio.played.push(this.src);
    this.paused = false;
    this.timer = setTimeout(() => {
      this.paused = true;
      this.onended?.();
    }, 100);
    return Promise.resolve();
  }

  pause(): void {
    if (this.timer) clearTimeout(this.timer);
    this.paused = true;
    this.onpause?.();
  }
}

/** A speech route that answers every text, except the ones listed as failing. */
function speechRoute(failing: string[] = []) {
  const asked: string[] = [];
  const fetchImpl = vi.fn(async (_url: unknown, init?: { body?: unknown }) => {
    const { text } = JSON.parse(String(init?.body)) as { text: string };
    asked.push(text);
    return failing.includes(text)
      ? ({ ok: false } as Response)
      : ({ ok: true, blob: async () => new Blob([text]) } as unknown as Response);
  });
  return { asked, fetchImpl: fetchImpl as unknown as typeof fetch };
}

const hooks = () => ({ onStart: vi.fn(), onEnd: vi.fn() });
/** Long enough for any sentence in these tests to finish, tail included. */
const finish = () => vi.advanceTimersByTimeAsync(5000);

beforeEach(() => {
  vi.useFakeTimers();
  FakeAudio.played = [];
  let next = 0;
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("URL", { createObjectURL: () => `clip-${++next}`, revokeObjectURL: () => {} });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("SpeechPlayer", () => {
  it("speaks one sentence and frees the mic when it ends", async () => {
    const route = speechRoute();
    const h = hooks();
    const done = new SpeechPlayer(h, route.fetchImpl).say("भेज दूं?");
    await finish();
    expect(await done).toBe(true);
    expect(route.asked).toEqual(["भेज दूं?"]);
    expect(h.onStart).toHaveBeenCalledTimes(1);
    expect(h.onEnd).toHaveBeenCalledTimes(1);
  });

  it("speaks several sentences in order, holding the mic until the last one ends", async () => {
    const route = speechRoute();
    const h = hooks();
    const done = new SpeechPlayer(h, route.fetchImpl).say(["one", "two", "three"]);
    // Every part is requested straight away, before the first has finished.
    await vi.advanceTimersByTimeAsync(50);
    expect(route.asked).toEqual(["one", "two", "three"]);
    expect(h.onEnd).not.toHaveBeenCalled();

    await finish();
    expect(await done).toBe(true);
    expect(FakeAudio.played).toEqual(["clip-1", "clip-2", "clip-3"]);
    expect(h.onStart).toHaveBeenCalledTimes(3);
    expect(h.onEnd).toHaveBeenCalledTimes(1);
  });

  it("stops at a part that cannot be fetched, and still frees the mic", async () => {
    const route = speechRoute(["two"]);
    const h = hooks();
    const done = new SpeechPlayer(h, route.fetchImpl).say(["one", "two", "three"]);
    await finish();
    expect(await done).toBe(false);
    expect(FakeAudio.played).toEqual(["clip-1"]);
    expect(h.onEnd).toHaveBeenCalledTimes(1);
  });

  it("skips blank parts and has nothing to play for an empty list", async () => {
    const route = speechRoute();
    const h = hooks();
    const done = new SpeechPlayer(h, route.fetchImpl).say(["", "  ", "only"]);
    await finish();
    expect(await done).toBe(true);
    expect(route.asked).toEqual(["only"]);

    const empty = new SpeechPlayer(h, route.fetchImpl).say([]);
    await finish();
    expect(await empty).toBe(true);
  });

  it("can be stopped part-way, which frees the mic once", async () => {
    const route = speechRoute();
    const h = hooks();
    const player = new SpeechPlayer(h, route.fetchImpl);
    const done = player.say(["one", "two", "three"]);
    await vi.advanceTimersByTimeAsync(50);
    player.stop();
    await finish();
    expect(await done).toBe(false);
    expect(FakeAudio.played).toEqual(["clip-1"]);
    expect(h.onEnd).toHaveBeenCalledTimes(1);
  });

  it("lets a newer request take over without freeing the mic in between", async () => {
    const route = speechRoute();
    const h = hooks();
    const player = new SpeechPlayer(h, route.fetchImpl);
    const first = player.say(["one", "two"]);
    await vi.advanceTimersByTimeAsync(50);
    const second = player.say("newer");
    await finish();
    expect(await first).toBe(false);
    expect(await second).toBe(true);
    // The older request never frees the mic; the newer one does, once, at its end.
    expect(h.onEnd).toHaveBeenCalledTimes(1);
    expect(route.asked).toEqual(["one", "two", "newer"]);
  });
});
