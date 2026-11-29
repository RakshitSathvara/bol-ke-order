"use client";

import { useEffect, useRef } from "react";
import type { OrderStatus } from "@/domain/schema";
import { statusChanges, untold, type StatusChange } from "@/lib/orders/statusAlerts";
import type { OrderSummary } from "@/lib/shop/types";

/**
 * Watches the shop's orders while a store screen is open: every 15 seconds,
 * as the distributor's inbox does, and at once when the app comes back into
 * view. Each status the watch has seen is kept on the device, so a change
 * made while the app was closed is told when it opens again, and a change
 * told in one tab is not told again in another.
 */

const EVERY_MS = 15_000;
const SEEN_KEY = "bko_order_statuses";

/** Fired when a distributor moved an order on, so open lists can reload. */
export const ORDERS_CHANGED = "bko-orders-changed";

/**
 * Fired with the sentences to say about the changes. The order page claims it
 * (preventDefault) and says them itself, since it pauses the mic while
 * speaking; on any other screen the store frame says them.
 */
export const STATUS_SPEECH = "bko-status-speech";

function readSeen(): Map<string, OrderStatus> | null {
  try {
    const stored = window.localStorage.getItem(SEEN_KEY);
    return stored ? new Map(Object.entries(JSON.parse(stored) as Record<string, OrderStatus>)) : null;
  } catch {
    return null; // nothing kept, or storage blocked: start from what is there now
  }
}

function writeSeen(seen: Map<string, OrderStatus>): void {
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(Object.fromEntries(seen)));
  } catch {
    // Not kept on this device; the watch still works while the page is open.
  }
}

/** Calls onChanges with what distributors did since the last look. */
export function useOrderStatusWatch(onChanges: (changes: StatusChange[]) => void): void {
  const latest = useRef(onChanges);
  useEffect(() => {
    latest.current = onChanges;
  }, [onChanges]);

  useEffect(() => {
    let stopped = false;
    let checking = false;
    let seen = readSeen();

    async function check() {
      // One look at a time, so two answers arriving out of order cannot tell a change twice.
      if (checking || document.visibilityState === "hidden") return;
      checking = true;
      try {
        await look();
      } finally {
        checking = false;
      }
    }

    async function look() {
      let orders: OrderSummary[];
      try {
        const response = await fetch("/api/store/orders");
        if (!response.ok) return;
        orders = ((await response.json()) as { orders: OrderSummary[] }).orders;
      } catch {
        return; // offline for now: try again on the next tick
      }
      if (stopped) return;
      if (seen) {
        const moved = statusChanges(seen, orders);
        if (moved.length > 0) {
          // Another tab may have told these already; this one still reloads its lists.
          const news = untold(moved, readSeen());
          if (news.length > 0) latest.current(news);
          window.dispatchEvent(new Event(ORDERS_CHANGED));
        }
      }
      seen = new Map(orders.map((order) => [order.id, order.status]));
      writeSeen(seen);
    }

    void check();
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
  }, []);
}

/** Reloads a screen when the watch sees a distributor move an order on. */
export function useOnOrdersChanged(reload: () => void): void {
  useEffect(() => {
    window.addEventListener(ORDERS_CHANGED, reload);
    return () => window.removeEventListener(ORDERS_CHANGED, reload);
  }, [reload]);
}
