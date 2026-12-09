"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/** One value from the page's address, such as ?order=…; null while the server renders. */
export function useQuery(name: string): string | null {
  return useSyncExternalStore(
    never,
    () => new URLSearchParams(window.location.search).get(name),
    () => null,
  );
}
