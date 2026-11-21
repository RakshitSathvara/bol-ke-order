import { describe, expect, it } from "vitest";
import { computePeaks, resamplePeaks, rmsLevel } from "@/lib/client/peaks";
import { actionsFor, isOrderAction, transitionFor } from "@/lib/distributor/status";

describe("order status rules", () => {
  it("offers a new order to be accepted or declined, and nothing else", () => {
    expect(actionsFor("sent").sort()).toEqual(["accept", "decline"]);
  });

  it("moves an accepted order forward one step at a time", () => {
    expect(actionsFor("accepted")).toEqual(["dispatch"]);
    expect(actionsFor("dispatched")).toEqual(["deliver"]);
  });

  it("leaves a finished order alone", () => {
    expect(actionsFor("delivered")).toEqual([]);
    expect(actionsFor("declined")).toEqual([]);
  });

  it("names where each action starts and ends", () => {
    expect(transitionFor("accept")).toEqual({ from: "sent", to: "accepted" });
    expect(transitionFor("decline")).toEqual({ from: "sent", to: "declined" });
    expect(transitionFor("dispatch")).toEqual({ from: "accepted", to: "dispatched" });
    expect(transitionFor("deliver")).toEqual({ from: "dispatched", to: "delivered" });
  });

  it("recognises only real actions", () => {
    expect(isOrderAction("accept")).toBe(true);
    expect(isOrderAction("cancel")).toBe(false);
    expect(isOrderAction("toString")).toBe(false);
    expect(isOrderAction(undefined)).toBe(false);
  });
});

describe("waveform maths", () => {
  it("reduces samples to peaks scaled to the loudest", () => {
    const samples = new Float32Array([0, 0.1, -0.5, 0.2, 0.25, -0.05, 0, 0]);
    const peaks = computePeaks(samples, 4);
    expect(peaks).toHaveLength(4);
    [0.2, 1, 0.5, 0].forEach((expected, index) => expect(peaks[index]).toBeCloseTo(expected));
  });

  it("gives all zeros for silence and nothing for no audio", () => {
    expect(computePeaks(new Float32Array(8), 4)).toEqual([0, 0, 0, 0]);
    expect(computePeaks(new Float32Array(0), 4)).toEqual([]);
    expect(computePeaks(new Float32Array(8), 0)).toEqual([]);
  });

  it("copes with fewer samples than bars", () => {
    expect(computePeaks(new Float32Array([0.5, -1]), 8)).toEqual([0.5, 1]);
  });

  it("stretches and squeezes peaks to fit a width", () => {
    expect(resamplePeaks([0, 1], 4)).toEqual([0, 0, 1, 1]);
    expect(resamplePeaks([0.2, 0.9, 0.1, 0.4], 2)).toEqual([0.9, 0.4]);
    expect(resamplePeaks([], 4)).toEqual([]);
  });

  it("measures the level of a frame", () => {
    expect(rmsLevel(new Float32Array([0.5, -0.5, 0.5, -0.5]))).toBeCloseTo(0.5);
    expect(rmsLevel(new Float32Array(4))).toBe(0);
    expect(rmsLevel(new Float32Array(0))).toBe(0);
  });
});
