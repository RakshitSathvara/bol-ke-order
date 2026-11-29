"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether the browser has a network connection. "Offline" is certain: the
 * phone has no network. "Online" can still be a network with no internet,
 * which shows up as a failed request instead.
 */

function subscribe(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/** True while the browser reports no connection; the screen updates when that changes. */
export function useOffline(): boolean {
  return useSyncExternalStore(subscribe, isOffline, () => false);
}
