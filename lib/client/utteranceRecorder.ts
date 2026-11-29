/**
 * Microphone capture that cuts speech into utterances.
 *
 * One tap opens the mic. A MediaRecorder runs the whole time; when speech has
 * been heard and is followed by SILENCE_MS of quiet (or the clip reaches
 * MAX_UTTERANCE_MS), the recorder is stopped, its clip is handed to
 * onUtterance, and a fresh recorder starts. Each clip is a complete file the
 * server can pass straight to speech-to-text.
 *
 * Tune the constants on the rehearsal recordings, not by ear.
 */

// 1.5 s, as Activity 2 asks: a shopkeeper pauses mid-list to look at the shelf.
const SILENCE_MS = 1500;
const MAX_UTTERANCE_MS = 25_000;
/** Restart a clip that has heard nothing, so leading silence stays short. */
const IDLE_RESTART_MS = 5000;
/** Voice must last this long before it counts as speech (ignores clicks). */
const MIN_SPEECH_MS = 150;
/** RMS level (0 to 1) above which a frame counts as voice. */
const VOICE_THRESHOLD = 0.02;
const TICK_MS = 50;

const MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/mp4",
];

export type RecorderError = "unsupported" | "permission_denied" | "no_microphone";

export type RecorderCallbacks = {
  onUtterance: (audio: Blob, durationMs: number) => void;
  /** Called about 20 times a second with the input level, 0 to 1. */
  onLevel?: (level: number) => void;
};

export class UtteranceRecorder {
  private stream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private samples: Float32Array<ArrayBuffer> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private recorder: MediaRecorder | null = null;
  private mimeType = "";

  private muted = false;
  private segmentStartedAt = 0;
  private voicedMs = 0;
  private heardSpeech = false;
  private lastVoiceAt = 0;

  constructor(private readonly callbacks: RecorderCallbacks) {}

  /** Opens the mic. Must be called from a tap. Throws a RecorderError code. */
  async start(): Promise<void> {
    if (
      typeof MediaRecorder === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      throw "unsupported" satisfies RecorderError;
    }
    const mimeType = MIME_CANDIDATES.find((type) =>
      MediaRecorder.isTypeSupported(type),
    );
    if (!mimeType) throw "unsupported" satisfies RecorderError;
    this.mimeType = mimeType;

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (error) {
      const name = error instanceof DOMException ? error.name : "";
      throw (
        name === "NotFoundError" ? "no_microphone" : "permission_denied"
      ) satisfies RecorderError;
    }

    this.audioContext = new AudioContext();
    await this.audioContext.resume();
    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 1024;
    this.samples = new Float32Array(this.analyser.fftSize);
    this.audioContext.createMediaStreamSource(this.stream).connect(this.analyser);

    this.beginSegment();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  /** Closes the mic. A clip in which speech was heard is still delivered. */
  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.endSegment(this.heardSpeech && !this.muted);
    this.muted = false;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    void this.audioContext?.close();
    this.audioContext = null;
    this.analyser = null;
    this.callbacks.onLevel?.(0);
  }

  /** The live analyser on the microphone, for drawing a waveform. Null when closed. */
  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  /**
   * Stops listening without closing the mic, and throws away the clip in
   * progress. Used while the app itself is speaking.
   */
  mute(): void {
    if (this.muted) return;
    this.muted = true;
    this.endSegment(false);
    this.callbacks.onLevel?.(0);
  }

  /** Resumes listening with a fresh clip. */
  unmute(): void {
    if (!this.muted) return;
    this.muted = false;
    this.beginSegment();
  }

  private beginSegment(): void {
    if (!this.stream) return;
    this.recorder = new MediaRecorder(this.stream, {
      mimeType: this.mimeType,
      audioBitsPerSecond: 32_000,
    });
    this.segmentStartedAt = performance.now();
    this.voicedMs = 0;
    this.heardSpeech = false;
    this.lastVoiceAt = 0;
    this.recorder.start();
  }

  private endSegment(deliver: boolean): void {
    const recorder = this.recorder;
    this.recorder = null;
    if (!recorder || recorder.state === "inactive") return;

    const durationMs = Math.round(performance.now() - this.segmentStartedAt);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => {
      if (!deliver || chunks.length === 0) return;
      const audio = new Blob(chunks, { type: recorder.mimeType || this.mimeType });
      this.callbacks.onUtterance(audio, durationMs);
    };
    recorder.stop();
  }

  private level(): number {
    if (!this.analyser || !this.samples) return 0;
    this.analyser.getFloatTimeDomainData(this.samples);
    let sum = 0;
    for (const sample of this.samples) sum += sample * sample;
    return Math.sqrt(sum / this.samples.length);
  }

  private tick(): void {
    if (this.muted) return;
    const now = performance.now();
    const level = this.level();
    this.callbacks.onLevel?.(Math.min(1, level * 6));

    if (level >= VOICE_THRESHOLD) {
      this.voicedMs += TICK_MS;
      this.lastVoiceAt = now;
      if (this.voicedMs >= MIN_SPEECH_MS) this.heardSpeech = true;
    } else if (!this.heardSpeech) {
      this.voicedMs = 0;
    }

    const elapsed = now - this.segmentStartedAt;
    if (this.heardSpeech) {
      if (now - this.lastVoiceAt >= SILENCE_MS || elapsed >= MAX_UTTERANCE_MS) {
        this.endSegment(true);
        this.beginSegment();
      }
    } else if (elapsed >= IDLE_RESTART_MS && this.voicedMs === 0) {
      this.endSegment(false);
      this.beginSegment();
    }
  }
}
