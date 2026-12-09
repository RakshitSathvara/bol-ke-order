/**
 * Days as the shop counts them: in India, wherever the server runs. A day is
 * written yyyy-mm-dd, so days compare as text.
 */

const OFFSET_MS = 5.5 * 60 * 60 * 1000; // India has one time zone and no summer time
const DAY_MS = 86_400_000;

/** The day a moment falls on in India. */
export const dayOf = (moment: Date | string): string =>
  new Date(new Date(moment).getTime() + OFFSET_MS).toISOString().slice(0, 10);

export const today = (now: Date = new Date()): string => dayOf(now);

/** The moment a day begins in India. */
export const startOfDay = (day: string): Date => new Date(Date.parse(`${day}T00:00:00Z`) - OFFSET_MS);

export const addDays = (day: string, days: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** The first day of the month a day is in, moved by whole months. */
export function monthOf(day: string, move = 0): string {
  const date = new Date(`${day.slice(0, 7)}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + move);
  return date.toISOString().slice(0, 10);
}

/** 0 is Sunday. */
export const weekdayOf = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay();

/** True for a real day written yyyy-mm-dd: not "2026-02-30". */
export function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
