import { computePeaks } from "./peaks";

/**
 * Plays the app's spoken questions and summary through /api/store/tts.
 * The mic must not hear the app's own voice, so onStart / onEnd let the caller
 * pause listening for exactly as long as audio is playing.
 */

export type SpeechHooks = {
  /** Called as playback begins, with what a waveform needs to draw it. */
  onStart?: (playing: { peaks: number[] | null; progress: () => number }) => void;
  onEnd?: () => void;
};

/** How many bars a sentence is reduced to; the waveform resamples to fit its width. */
const PEAK_BUCKETS = 160;

let decoder: AudioContext | null = null;

/** Decodes the MP3 to read its shape. Playback itself stays a plain audio element. */
async function peaksOf(blob: Blob): Promise<number[] | null> {
  try {
    decoder ??= new AudioContext();
    const buffer = await decoder.decodeAudioData(await blob.arrayBuffer());
    return computePeaks(buffer.getChannelData(0), PEAK_BUCKETS);
  } catch {
    return null; // the sentence still plays; the waveform falls back to a generic shape
  }
}

/** Gap after playback before listening resumes, so the tail is not recorded. */
const TAIL_MS = 250;

export class SpeechPlayer {
  private audio: HTMLAudioElement | null = null;
  private objectUrl: string | null = null;
  /** Bumped by every say() and stop(); a stale request sees a newer number and gives up. */
  private generation = 0;

  constructor(
    private readonly hooks: SpeechHooks = {},
    // Wrapped: calling a stored `fetch` as a method fails with "Illegal invocation".
    private readonly fetchImpl: typeof fetch = (...args) => fetch(...args),
  ) {}

  /**
   * Speaks the text. Resolves true once it has finished playing, false if it
   * could not be fetched or played, or was replaced by a newer request. The
   * caller always shows the same text on screen, so false needs no handling.
   */
  async say(text: string): Promise<boolean> {
    const mine = ++this.generation;
    this.halt();

    let blob: Blob;
    try {
      const response = await this.fetchImpl("/api/store/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!response.ok) return this.abandon(mine);
      blob = await response.blob();
    } catch {
      return this.abandon(mine);
    }
    const peaks = await peaksOf(blob);
    if (mine !== this.generation) return false;

    const audio = (this.audio ??= new Audio());
    this.objectUrl = URL.createObjectURL(blob);
    audio.src = this.objectUrl;

    this.hooks.onStart?.({
      peaks,
      progress: () => (audio.duration > 0 ? audio.currentTime / audio.duration : 0),
    });
    try {
      await audio.play();
      await new Promise<void>((resolve) => {
        audio.onended = () => resolve();
        audio.onerror = () => resolve();
        audio.onpause = () => resolve();
      });
      await new Promise((resolve) => setTimeout(resolve, TAIL_MS));
      return mine === this.generation;
    } catch {
      return false; // e.g. the browser blocked playback
    } finally {
      // A newer say() has already taken over the mic; do not un-pause under it.
      if (mine === this.generation) {
        this.release();
        this.hooks.onEnd?.();
      }
    }
  }

  /**
   * Gives up before playing. If this request interrupted earlier speech, the
   * mic is still paused from that, so it is released here.
   */
  private abandon(mine: number): false {
    if (mine === this.generation) this.hooks.onEnd?.();
    return false;
  }

  /** Stops anything playing and cancels a request still in flight. */
  stop(): void {
    this.generation++;
    this.halt();
    this.hooks.onEnd?.();
  }

  private halt(): void {
    if (this.audio && !this.audio.paused) this.audio.pause();
    this.release();
  }

  private release(): void {
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
  }
}
