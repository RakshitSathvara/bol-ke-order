"use client";

import { useEffect, useRef } from "react";
import { resamplePeaks, rmsLevel } from "@/lib/client/peaks";

/**
 * The speech waveform.
 *   live:     the microphone, scrolling right to left as you speak
 *   playback: the app's own sentence, filling in as it is spoken
 *   idle:     a quiet baseline
 * Drawn on a canvas; colours come from the page's design tokens.
 */

export type Playback = {
  /** The whole sentence as bars, each 0 to 1. Null if it could not be read. */
  peaks: number[] | null;
  /** How far through the sentence playback is, 0 to 1. */
  progress: () => number;
};

const BAR = 3; // bar width in CSS pixels
const GAP = 2;
const SAMPLE_MS = 45; // how often a new live bar is added

export function Waveform({
  mode,
  getAnalyser,
  playback,
  label,
  className = "",
}: {
  mode: "idle" | "live" | "playback";
  getAnalyser?: () => AnalyserNode | null;
  playback?: Playback | null;
  label: string;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // Latest props, readable from the animation loop without restarting it.
  const live = useRef({ mode, getAnalyser, playback });
  useEffect(() => {
    live.current = { mode, getAnalyser, playback };
  }, [mode, getAnalyser, playback]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    let frame = 0;
    let levels: number[] = []; // live history, oldest first
    let lastSample = 0;
    let samples: Float32Array<ArrayBuffer> | null = null;
    let colours = { brand: "#0d7556", info: "#1f4fbf", quiet: "#d3cdc0" };
    let coloursReadAt = 0;

    const fit = () => {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(canvas);
    fit();

    const draw = (now: number) => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const count = Math.max(1, Math.floor((width + GAP) / (BAR + GAP)));
      const { mode: current, getAnalyser: analyserOf, playback: sentence } = live.current;

      // Tokens change with light and dark mode; re-read them now and then.
      if (now - coloursReadAt > 1000) {
        const style = getComputedStyle(canvas);
        colours = {
          brand: style.getPropertyValue("--brand").trim() || colours.brand,
          info: style.getPropertyValue("--info").trim() || colours.info,
          quiet: style.getPropertyValue("--line-strong").trim() || colours.quiet,
        };
        coloursReadAt = now;
      }

      let bars: { height: number; colour: string; alpha: number }[];
      if (current === "live") {
        const analyser = analyserOf?.() ?? null;
        if (analyser && now - lastSample >= SAMPLE_MS) {
          if (!samples || samples.length !== analyser.fftSize) {
            samples = new Float32Array(analyser.fftSize);
          }
          analyser.getFloatTimeDomainData(samples);
          // Speech sits low on a 0-1 scale; lift it so quiet talk still shows.
          levels.push(Math.min(1, rmsLevel(samples) * 7));
          lastSample = now;
        }
        if (levels.length > count) levels = levels.slice(levels.length - count);
        const padding = count - levels.length;
        bars = Array.from({ length: count }, (_, index) => {
          const level = index < padding ? 0 : levels[index - padding];
          // Older bars fade, so the eye is drawn to what was just said.
          return { height: level, colour: colours.brand, alpha: 0.35 + 0.65 * (index / count) };
        });
      } else if (current === "playback" && sentence) {
        const shape = sentence.peaks
          ? resamplePeaks(sentence.peaks, count)
          : // Could not read the audio: a gentle moving shape instead.
            Array.from({ length: count }, (_, index) => 0.35 + 0.25 * Math.sin(index / 2 + now / 180));
        const done = Math.round(Math.min(1, Math.max(0, sentence.progress())) * count);
        bars = shape.map((peak, index) => ({
          height: peak,
          colour: index < done ? colours.info : colours.quiet,
          alpha: 1,
        }));
        levels = [];
      } else {
        bars = Array.from({ length: count }, () => ({ height: 0, colour: colours.quiet, alpha: 1 }));
        levels = [];
      }

      context.clearRect(0, 0, width, height);
      const middle = height / 2;
      bars.forEach((bar, index) => {
        const tall = Math.max(2, bar.height * (height - 2));
        context.globalAlpha = bar.alpha;
        context.fillStyle = bar.height === 0 ? colours.quiet : bar.colour;
        context.beginPath();
        context.roundRect(index * (BAR + GAP), middle - tall / 2, BAR, tall, BAR / 2);
        context.fill();
      });
      context.globalAlpha = 1;
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={label}
      className={`block w-full ${className}`}
    />
  );
}
