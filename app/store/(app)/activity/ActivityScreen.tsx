"use client";

import { ClockIcon, MicIcon, PulseIcon, WordsIcon } from "@/components/icons";
import { Button, Card, EmptyState, LoadError, PageHeader, Skeleton, Stat } from "@/components/ui";
import { useResource } from "@/lib/client/api";
import { dateTime, seconds } from "@/lib/client/format";
import { SLOW_MS } from "@/lib/shop/stats";
import type { ActivityRow, SpeedStats } from "@/lib/shop/types";
import { SPOKEN_LANGUAGE_NAMES, isSpokenLanguage } from "@/lib/stt/language";
import { useLang, useT } from "@/lib/i18n";

/**
 * Which language a clip was heard in, and how sure speech-to-text was of its
 * own guess, so a wrong guess can be seen on a phone (Plan 03, step 5). When
 * the guess was in doubt, the clip was heard again in another language.
 */
function HeardIn({ row }: { row: ActivityRow }) {
  const t = useT();
  const { lang } = useLang();
  if (!row.language_code) return null;
  const name = (code: string) => {
    if (isSpokenLanguage(code)) return t(SPOKEN_LANGUAGE_NAMES[code]);
    // Another language speech-to-text guessed, named in the screen's language.
    try {
      return new Intl.DisplayNames([lang === "gu" ? "gu" : "en"], { type: "language" }).of(code.split("-")[0]) ?? code;
    } catch {
      return code;
    }
  };
  const sure = row.language_probability === null ? null : `${Math.round(row.language_probability * 100)}%`;
  if (row.heard_as && row.heard_as !== row.language_code) {
    return (
      <span className="block text-sm text-warn">
        {t("First heard as {guess} ({sure}), then in {language}", {
          guess: name(row.heard_as),
          sure: sure ?? "?",
          language: name(row.language_code),
        })}
      </span>
    );
  }
  return (
    <span className="block text-sm text-ink-3" title={t("How sure speech-to-text was of the language")}>
      {name(row.language_code)}
      {sure && <span className="tabular-nums"> · {sure}</span>}
    </span>
  );
}

/** Bar for one utterance: how long hearing and understanding took, against the target. */
function SpeedBar({ row }: { row: ActivityRow }) {
  const stt = row.stt_ms ?? 0;
  const parse = row.parse_ms ?? 0;
  const scale = 5000; // the bar is full at 5 seconds
  const slow = stt + parse > SLOW_MS;
  const t = useT();
  return (
    <div
      className="relative h-2.5 w-full overflow-hidden rounded-full bg-line/70"
      role="img"
      aria-label={t("सुनना {a}, समझना {b}", { a: seconds(row.stt_ms), b: seconds(row.parse_ms) })}
    >
      <div
        className={`absolute inset-y-0 left-0 rounded-l-full ${slow ? "bg-warn" : "bg-brand"}`}
        style={{ width: `${Math.min(100, (stt / scale) * 100)}%` }}
      />
      <div
        className={`absolute inset-y-0 ${slow ? "bg-warn/55" : "bg-brand/50"}`}
        style={{
          left: `${Math.min(100, (stt / scale) * 100)}%`,
          width: `${Math.min(100 - Math.min(100, (stt / scale) * 100), (parse / scale) * 100)}%`,
        }}
      />
      {/* The 3-second target. */}
      <div className="absolute inset-y-0 w-px bg-ink-3" style={{ left: `${(SLOW_MS / scale) * 100}%` }} />
    </div>
  );
}

export function ActivityScreen() {
  const t = useT();
  const activity = useResource<{ rows: ActivityRow[]; stats: SpeedStats }>("/api/store/activity");
  const stats = activity.data?.stats;
  const rows = activity.data?.rows ?? [];

  return (
    <>
      <PageHeader
        title={t("Activity")}
        subtitle={t("App ने क्या सुना और कितनी जल्दी समझा। Target: बोलने के 3 second में line screen पर।")}
        actions={
          <Button variant="secondary" onClick={activity.reload}>
            {t("Refresh")}
          </Button>
        }
      />

      {activity.error && !activity.data ? (
        <LoadError onRetry={activity.reload} />
      ) : !stats ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((key) => (
              <Skeleton key={key} className="h-24" />
            ))}
          </div>
          <Skeleton className="h-72" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat icon={<MicIcon />} label={t("सुनी गई बातें")} value={stats.samples} sub={t("पिछली 100 में से")} />
            <Stat icon={<WordsIcon />} label={t("सुनने में")} value={seconds(stats.median_stt_ms)} sub={t("आधी बार इससे कम")} />
            <Stat icon={<PulseIcon />} label={t("समझने में")} value={seconds(stats.median_parse_ms)} sub={t("आधी बार इससे कम")} />
            <Stat
              icon={<ClockIcon />}
              tone={stats.slow > 0 ? "warn" : "neutral"}
              label={t("कुल समय")}
              value={seconds(stats.median_total_ms)}
              sub={
                stats.p95_total_ms === null
                  ? t("अभी नापा नहीं")
                  : t("सबसे धीमा {slowest} · {n} बार 3 s से ऊपर", { slowest: seconds(stats.p95_total_ms), n: stats.slow })
              }
            />
          </div>

          <Card className="mt-6 overflow-hidden">
            {rows.length === 0 ? (
              <EmptyState
                icon={<MicIcon size={26} />}
                title={t("अभी कुछ सुना नहीं")}
                body={t("Order बोलिये, हर बात और उसका समय यहाँ दिखेगा।")}
              />
            ) : (
              <>
                <div className="hidden grid-cols-[150px_minmax(0,1fr)_72px_72px_72px_170px] gap-4 border-b border-line bg-surface-2 px-6 py-2.5 text-[13px] font-bold uppercase tracking-wider text-ink-3 lg:grid">
                  <span>{t("कब")}</span>
                  <span>{t("क्या सुना")}</span>
                  <span className="text-right">{t("सुनना")}</span>
                  <span className="text-right">{t("समझना")}</span>
                  <span className="text-right">{t("कुल")}</span>
                  <span>{t("3 s के मुकाबले")}</span>
                </div>
                <ul>
                  {rows.map((row) => {
                    const total =
                      row.stt_ms !== null && row.parse_ms !== null ? row.stt_ms + row.parse_ms : null;
                    return (
                      <li
                        key={row.id}
                        className="grid gap-x-4 gap-y-1.5 border-b border-line px-4 py-3 last:border-b-0 lg:grid-cols-[150px_minmax(0,1fr)_72px_72px_72px_170px] lg:items-center lg:px-6"
                      >
                        <span className="text-sm text-ink-3">{dateTime(row.created_at)}</span>
                        <span className="min-w-0">
                          <span className="block font-medium lg:truncate" title={row.transcript ?? undefined}>
                            {row.transcript || <span className="text-ink-3">{t("(कुछ सुनाई नहीं दिया)")}</span>}
                          </span>
                          <HeardIn row={row} />
                        </span>
                        <span className="hidden text-right text-[15px] tabular-nums text-ink-2 lg:block">
                          {seconds(row.stt_ms)}
                        </span>
                        <span className="hidden text-right text-[15px] tabular-nums text-ink-2 lg:block">
                          {seconds(row.parse_ms)}
                        </span>
                        <span
                          className={`hidden text-right text-[15px] font-semibold tabular-nums lg:block ${
                            total !== null && total > SLOW_MS ? "text-warn" : ""
                          }`}
                        >
                          {seconds(total)}
                        </span>
                        <div className="flex items-center gap-3">
                          <SpeedBar row={row} />
                          <span className="shrink-0 text-sm tabular-nums text-ink-2 lg:hidden">
                            {seconds(total ?? row.stt_ms)}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </Card>
          <p className="mt-3 text-sm text-ink-3">
            {t("गहरा हिस्सा सुनने का समय है, हल्का हिस्सा समझने का। खड़ी लकीर 3 second का target है। जिन बातों में सिर्फ़ सवाल का जवाब था, उनमें समझने का समय नहीं होता।")}
          </p>
        </>
      )}
    </>
  );
}
