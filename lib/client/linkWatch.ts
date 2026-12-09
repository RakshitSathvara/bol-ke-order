"use client";

import { useEffect, useRef } from "react";
import { linkAnswers, type LinkAnswer } from "@/lib/links/answers";
import type { StoreLinks } from "@/lib/links/types";

/**
 * While the shop waits on a distributor's yes, looks for the answer every 15
 * seconds, as the order watch does (lib/client/statusWatch.ts), and at once
 * when the app comes back into view (Plan 04, step 7).
 */

const EVERY_MS = 15_000;

/** Fired when a distributor answered, so open screens can load again. */
export const LINKS_CHANGED = "bko-links-changed";

export function useLinkAnswers(
  waiting: { id: string; name: string }[] | undefined,
  onAnswers: (answers: LinkAnswer[]) => void,
): void {
  const latest = useRef(onAnswers);
  useEffect(() => {
    latest.current = onAnswers;
  }, [onAnswers]);

  // Restart only when who is being waited on changes.
  const key = (waiting ?? []).map((one) => one.id).join(",");
  useEffect(() => {
    if (!waiting || waiting.length === 0) return;
    let stopped = false;
    let checking = false;

    async function check() {
      if (checking || document.visibilityState === "hidden") return;
      checking = true;
      try {
        const response = await fetch("/api/store/links");
        if (!response.ok || stopped) return;
        const answers = linkAnswers(waiting!, ((await response.json()) as StoreLinks).links);
        if (answers.length > 0 && !stopped) {
          latest.current(answers);
          window.dispatchEvent(new Event(LINKS_CHANGED));
        }
      } catch {
        // Offline for now: try again on the next tick.
      } finally {
        checking = false;
      }
    }

    const timer = setInterval(check, EVERY_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/** Reloads a screen when the watch sees a distributor answer. */
export function useOnLinksChanged(reload: () => void): void {
  useEffect(() => {
    window.addEventListener(LINKS_CHANGED, reload);
    return () => window.removeEventListener(LINKS_CHANGED, reload);
  }, [reload]);
}
