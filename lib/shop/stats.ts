import type { ActivityRow, SpeedStats } from "./types";

/** The plan's target: lines on screen within 3 seconds of the last word. */
export const SLOW_MS = 3000;

function percentile(sorted: number[], fraction: number): number | null {
  if (sorted.length === 0) return null;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(fraction * sorted.length) - 1));
  return sorted[index];
}

const sortedNumbers = (values: (number | null)[]) =>
  values.filter((value): value is number => value !== null).sort((a, b) => a - b);

/** Speed figures from utterance timings, so tuning is measured and not felt. */
export function speedStats(rows: Pick<ActivityRow, "stt_ms" | "parse_ms">[]): SpeedStats {
  const totals = sortedNumbers(
    rows.map((row) =>
      row.stt_ms !== null && row.parse_ms !== null ? row.stt_ms + row.parse_ms : null,
    ),
  );
  return {
    samples: rows.length,
    median_stt_ms: percentile(sortedNumbers(rows.map((row) => row.stt_ms)), 0.5),
    median_parse_ms: percentile(sortedNumbers(rows.map((row) => row.parse_ms)), 0.5),
    median_total_ms: percentile(totals, 0.5),
    p95_total_ms: percentile(totals, 0.95),
    slow: totals.filter((total) => total > SLOW_MS).length,
  };
}
