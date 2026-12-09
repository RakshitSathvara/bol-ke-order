"use client";

import { SEEN_COOKIE, type Site } from "@/lib/auth/cookieNames";
import { send } from "./api";

/** Signing out and into the demo, from the page. */

/** Signs this browser out of one site and opens its sign-in page. */
export async function signOut(site: Site): Promise<void> {
  const result = await send<{ next: string }>("POST", "/api/auth/signout", { site });
  window.location.assign(result.ok ? result.data.next : `/${site}/login`);
}

/**
 * Before opening the shared demo from the sign-in page: the device stops
 * counting as signed in, so the site's pages open the demo again instead of
 * the sign-in.
 */
export function forgetDevice(site: Site): void {
  document.cookie = `${SEEN_COOKIE[site]}=; Max-Age=0; path=/; samesite=lax`;
}
