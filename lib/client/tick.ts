/**
 * The tick for each new line on the order (Plan 03, step 6): a short tone
 * made in the browser, with no sound file. Each tick is shorter than the
 * 150 ms of voice the recorder needs before it counts something as speech,
 * so the mic never takes a tick for words.
 */

let context: AudioContext | null = null;

/** Call from a tap: a browser plays sound only after one. */
export function prepareTicks(): void {
  if (typeof AudioContext === "undefined") return;
  context ??= new AudioContext();
  void context.resume();
}

/** One tick per new line, three at most. */
export function playTicks(count: number): void {
  if (!context || count <= 0) return;
  const start = context.currentTime + 0.02;
  for (let i = 0; i < Math.min(count, 3); i++) {
    const at = start + i * 0.16;
    const tone = context.createOscillator();
    const gain = context.createGain();
    tone.type = "sine";
    tone.frequency.value = 1320;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.2, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
    tone.connect(gain).connect(context.destination);
    tone.start(at);
    tone.stop(at + 0.09);
  }
}
