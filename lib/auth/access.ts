/**
 * Same-origin check for state-changing requests, used by proxy.ts. Pure, so it
 * is unit-tested. A browser always sends Origin on a cross-site POST; a request
 * with no Origin is not a browser form attack.
 */
export function originAllowed(origin: string | null, host: string | null): boolean {
  if (!origin) return true;
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
