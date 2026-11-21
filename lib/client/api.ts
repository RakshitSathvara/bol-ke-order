"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

/** Small data helpers for the management screens: one GET hook, one sender. */

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string; field?: string };

/** Sends a JSON request to our own API. Never throws. */
export async function send<T>(
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<ApiResult<T>> {
  try {
    const response = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (response.ok) return { ok: true, data: json as T };
    return {
      ok: false,
      status: response.status,
      error: typeof json.error === "string" ? json.error : "failed",
      field: typeof json.field === "string" ? json.field : undefined,
    };
  } catch {
    return { ok: false, status: 0, error: "network" };
  }
}

export type Resource<T> = {
  data: T | null;
  /** True until the first answer arrives. */
  loading: boolean;
  /** A short code when the last load failed; data keeps its last good value. */
  error: string | null;
  reload: () => void;
  /** Replace the data locally after a successful change. */
  setData: (next: T | ((current: T | null) => T | null)) => void;
};

/** Loads one GET endpoint. A 401 sends the browser to that site's sign-in page. */
export function useResource<T>(path: string | null): Resource<T> {
  const router = useRouter();
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(path !== null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (path === null) return;
    let cancelled = false;
    fetch(path)
      .then(async (response) => {
        if (cancelled) return;
        if (response.status === 401) {
          // Send the browser to the sign-in page of the site this call belongs to.
          router.push(path.startsWith("/api/distributor") ? "/distributor/login" : "/store/login");
          return;
        }
        if (!response.ok) {
          setError("failed");
          return;
        }
        setData((await response.json()) as T);
        setError(null);
      })
      .catch(() => {
        if (!cancelled) setError("network");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [path, router, version]);

  const reload = useCallback(() => setVersion((current) => current + 1), []);
  return { data, loading, error, reload, setData };
}

/** Reloads a resource on a timer, so a screen left open stays current. */
export function useAutoReload(reload: () => void, everyMs: number): void {
  useEffect(() => {
    const timer = setInterval(reload, everyMs);
    return () => clearInterval(timer);
  }, [reload, everyMs]);
}
