/** How numbers, money and dates are written across the app. */

export function rupees(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "—";
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

/** 400 -> "0.4 s"; null -> "—". */
export function seconds(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "—";
  return `${(ms / 1000).toFixed(1)} s`;
}

type Lang = "en" | "hi";

const dayMonth = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
const clock = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });
const LOCALE = { en: "en-IN", hi: "hi-IN" } as const;
const WORDS = {
  en: { today: "Today", yesterday: "Yesterday", daysAgo: (days: number) => `${days} days ago` },
  hi: { today: "आज", yesterday: "कल", daysAgo: (days: number) => `${days} दिन पहले` },
} as const;

function daysBetween(a: Date, b: Date): number {
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((start(a) - start(b)) / 86_400_000);
}

/** "Today", "Yesterday", "12 days ago" (or "आज", "कल", "12 दिन पहले"); after a month, "14 Nov". */
export function relativeDay(iso: string, lang: Lang = "en", now = new Date()): string {
  const date = new Date(iso);
  const days = daysBetween(now, date);
  if (days <= 0) return WORDS[lang].today;
  if (days === 1) return WORDS[lang].yesterday;
  if (days <= 31) return WORDS[lang].daysAgo(days);
  return dayMonth.format(date);
}

/** "14 Nov, 9:45 pm" */
export function dateTime(iso: string): string {
  const date = new Date(iso);
  return `${dayMonth.format(date)}, ${clock.format(date)}`;
}

export function timeOfDay(iso: string): string {
  return clock.format(new Date(iso));
}

/** "Saturday, 21 November" or "शनिवार, 21 नवंबर" */
export function todayLine(lang: Lang = "en", now = new Date()): string {
  const weekday = new Intl.DateTimeFormat(LOCALE[lang], { weekday: "long" }).format(now);
  const date = new Intl.DateTimeFormat(LOCALE[lang], { day: "numeric", month: "long" }).format(now);
  return `${weekday}, ${date}`;
}

/** "Today, 9:45 pm", "Yesterday, 2:10 pm", "14 Nov, 9:45 pm" (or "आज, 9:45 pm"). */
export function whenText(iso: string | null, lang: Lang = "en", now = new Date()): string {
  if (!iso) return "—";
  const date = new Date(iso);
  const days = daysBetween(now, date);
  if (days <= 0) return `${WORDS[lang].today}, ${clock.format(date)}`;
  if (days === 1) return `${WORDS[lang].yesterday}, ${clock.format(date)}`;
  return `${dayMonth.format(date)}, ${clock.format(date)}`;
}

/** Order status as the shopkeeper reads it. Looked up through t() for English. */
export const STATUS_LABEL = {
  draft: "चालू",
  sent: "भेजा गया",
  accepted: "मंज़ूर",
  dispatched: "रास्ते में",
  delivered: "पहुँच गया",
  declined: "मना कर दिया",
  cancelled: "रद्द",
} as const;

/** The same statuses as the distributor reads them. Looked up through t() for Hindi. */
export const DISTRIBUTOR_STATUS_LABEL = {
  draft: "Draft",
  sent: "New",
  accepted: "Accepted",
  dispatched: "Dispatched",
  delivered: "Delivered",
  declined: "Declined",
  cancelled: "Cancelled",
} as const;
