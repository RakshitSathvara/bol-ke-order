import type { SpokenLanguage } from "@/lib/stt/language";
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
   * Speaks the text, or several texts one after another. Resolves true once
   * all of it has finished playing; false if a part could not be fetched or
   * played, or a newer request replaced it. The caller always shows the same
   * text on screen, so false needs no handling.
   *
   * The mic stays paused from the first sentence to the end of the last:
   * onEnd fires once, when this request is over.
   */
  async say(text: string | string[], language?: SpokenLanguage): Promise<boolean> {
    const parts = (Array.isArray(text) ? text : [text]).filter((part) => part.trim() !== "");
    const mine = ++this.generation;
    this.halt();
    // Fetch every part now, so the next one is ready when the last one ends.
    const fetched = parts.map((part) => this.fetchSpeech(part, language));
    try {
      for (const pending of fetched) {
        const blob = await pending;
        if (!blob || mine !== this.generation) return false;
        if (!(await this.play(blob, mine))) return false;
      }
      return true;
    } finally {
      // A newer say() has already taken over the mic; do not un-pause under it.
      // If this request interrupted earlier speech and then failed, the mic is
      // still paused from that, so it is released here too.
      if (mine === this.generation) {
        this.release();
        this.hooks.onEnd?.();
      }
    }
  }

  /** One sentence as audio, or null if it could not be fetched. */
  private async fetchSpeech(text: string, language?: SpokenLanguage): Promise<Blob | null> {
    try {
      const response = await this.fetchImpl("/api/store/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(language ? { text, language } : { text }),
      });
      return response.ok ? await response.blob() : null;
    } catch {
      return null;
    }
  }

  /** Plays one sentence to its end. False if it was interrupted or could not play. */
  private async play(blob: Blob, mine: number): Promise<boolean> {
    const peaks = await peaksOf(blob);
    if (mine !== this.generation) return false;

    const audio = (this.audio ??= new Audio());
    this.release();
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
    }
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
