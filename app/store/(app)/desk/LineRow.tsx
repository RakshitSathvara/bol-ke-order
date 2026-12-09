"use client";

import { useState, type FormEvent } from "react";
import { MinusIcon, PlusIcon, QuestionIcon, XIcon } from "@/components/icons";
import { Button, DeltaPill, IconButton, Pill, inputClass } from "@/components/ui";
import type { Distributor, SavedLine } from "@/domain/schema";
import { exactRupees, rupees, spellGrams } from "@/lib/client/format";
import { useT } from "@/lib/i18n";
import { toLatin } from "@/lib/i18n/latin";

/** One colour per distributor, in the shop's order. */
const TAG_STYLES = ["bg-brand-soft text-brand-strong", "bg-info-soft text-info", "bg-warn-soft text-warn"];
const DOT_STYLES = ["bg-brand", "bg-info", "bg-warn"];

export type DistributorTag = { name: string; slot: number };

/** The catalogue name, or what he said when nothing matched. */
export const lineName = (line: SavedLine) =>
  spellGrams(line.label ?? toLatin([line.item, line.variant, line.pack_size].filter(Boolean).join(" · ")));

export function DistributorChip({ tag }: { tag: DistributorTag }) {
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${TAG_STYLES[tag.slot % TAG_STYLES.length]}`}>
      {tag.name}
    </span>
  );
}

export function DistributorDot({ tag }: { tag: DistributorTag }) {
  return <span aria-hidden className={`h-3 w-3 shrink-0 rounded-full ${DOT_STYLES[tag.slot % DOT_STYLES.length]}`} />;
}

/** One line: what, whose, how it compares with last time, how many and for how much. */
export function LineRow({
  line,
  index,
  distributor,
  asking,
  busy,
  onQuantity,
  onRemove,
  agencies,
  onAgency,
}: {
  line: SavedLine;
  index: number;
  /** Whose order the line goes on; null while that is being asked. */
  distributor: DistributorTag | null;
  /** This line's question is the one on screen. */
  asking: boolean;
  busy: boolean;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
  /** On the review: every agency that has it now, with its rate side by side. */
  agencies?: Distributor[];
  onAgency?: (distributorId: string) => void;
}) {
  const t = useT();
  const name = lineName(line);
  const offers = agencies ? (line.rates ?? []).filter((rate) => rate.in_stock) : [];
  return (
    // One row when the list is wide enough, two when it is not: a container
    // query, so it follows the list's width and not the screen's.
    <li className={`@container rise border-b border-line px-4 py-3.5 last:border-b-0 ${asking ? "bg-warn-soft/50" : ""}`}>
      <div className="grid grid-cols-[28px_minmax(0,1fr)_40px] items-start gap-x-3 gap-y-2.5 @xl:grid-cols-[28px_minmax(0,1fr)_auto_auto_40px] @xl:items-center">
        <span className="col-start-1 row-start-1 grid h-7 w-7 place-items-center rounded-full bg-line/70 text-xs font-bold tabular-nums text-ink-2">
          {index + 1}
        </span>

        <div className="col-start-2 row-start-1 min-w-0">
          <p className="text-[18px] font-semibold leading-snug">{name}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {distributor && <DistributorChip tag={distributor} />}
            <DeltaPill delta={line.delta_vs_last} />
            {line.clarification && <Pill tone="warn">{t("Question")}</Pill>}
            {line.label === null && !line.clarification && <Pill tone="warn">{t("Not in the catalogue")}</Pill>}
            {/* Below 0.8 the app asks (Plan 03); 0.8 to 0.9 is accepted but highlighted. */}
            {!line.clarification && line.confidence < 0.9 && line.label !== null && (
              <Pill tone="warn">{t("Check this once")}</Pill>
            )}
          </div>
        </div>

        <IconButton
          label={t("Remove {name}", { name })}
          onClick={onRemove}
          disabled={busy}
          className="col-start-3 row-start-1 @xl:col-start-5"
        >
          <XIcon size={18} />
        </IconButton>

        <div className="col-span-2 col-start-2 row-start-2 flex items-center justify-between gap-4 @xl:col-span-2 @xl:col-start-3 @xl:row-start-1 @xl:justify-end">
          <div className="flex items-center rounded-xl border border-line-strong bg-surface">
            <button
              type="button"
              aria-label={t("One less")}
              disabled={busy || line.quantity === null || line.quantity <= 1}
              onClick={() => onQuantity((line.quantity ?? 1) - 1)}
              className="grid h-10 w-10 place-items-center rounded-l-xl text-ink-2 hover:bg-line/50 disabled:opacity-35"
            >
              <MinusIcon size={16} />
            </button>
            <span className="min-w-[5.5rem] px-1 text-center text-[15px] font-semibold tabular-nums">
              {line.quantity === null ? "?" : line.quantity} {line.unit}
            </span>
            <button
              type="button"
              aria-label={t("One more")}
              disabled={busy || line.quantity === null}
              onClick={() => onQuantity((line.quantity ?? 0) + 1)}
              className="grid h-10 w-10 place-items-center rounded-r-xl text-ink-2 hover:bg-line/50 disabled:opacity-35"
            >
              <PlusIcon size={16} />
            </button>
          </div>
          <span className="w-20 text-right text-[15px] font-semibold tabular-nums">
            {line.line_total === null ? (
              <span className="block text-xs font-medium text-ink-3">{t("price not known")}</span>
            ) : (
              rupees(line.line_total)
            )}
          </span>
        </div>
      </div>
      {offers.length > 1 && (
        <div role="group" aria-label={t("Agency for {name}", { name })} className="mt-3 flex flex-wrap gap-2 pl-10">
          {offers.map((rate) => {
            const chosen = rate.distributor_id === line.distributor_id;
            return (
              <button
                key={rate.distributor_id}
                type="button"
                aria-pressed={chosen}
                disabled={busy || chosen}
                onClick={() => onAgency?.(rate.distributor_id)}
                className={`rounded-xl border px-3 py-1.5 text-left text-sm transition-colors ${
                  chosen ? "border-brand bg-brand-soft text-brand-strong" : "border-line-strong bg-surface hover:border-brand"
                }`}
              >
                <span className="block font-semibold">
                  {agencies?.find((one) => one.id === rate.distributor_id)?.name}
                </span>
                <span className="block tabular-nums">
                  {rate.rate === null ? t("Rate not given") : `${exactRupees(rate.rate)} / ${line.unit}`}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </li>
  );
}

/**
 * The open question, large and at the top: it is spoken aloud as well, and
 * answered by voice or by one of up to four buttons.
 */
export function QuestionCard({
  line,
  busy,
  onOption,
  onQuantity,
}: {
  line: SavedLine;
  busy: boolean;
  onOption: (optionIndex: number) => void;
  onQuantity: (quantity: number) => void;
}) {
  const t = useT();
  const [typed, setTyped] = useState("");
  const question = line.clarification;
  if (!question) return null;

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = Number(typed);
    if (Number.isFinite(value) && value > 0) onQuantity(value);
  }

  return (
    <section aria-live="assertive" className="rise rounded-2xl border-2 border-warn-line bg-warn-soft p-4 lg:p-5">
      <p className="flex items-start gap-2.5 text-[20px] font-bold leading-snug text-warn">
        <QuestionIcon size={24} className="mt-0.5 shrink-0" />
        {spellGrams(toLatin(question.question_hi))}
      </p>
      {question.options.length > 0 ? (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {question.options.slice(0, 4).map((option, optionIndex) => (
            <button
              key={option}
              type="button"
              disabled={busy}
              onClick={() => onOption(optionIndex)}
              className="min-h-12 rounded-xl border border-warn-line bg-surface px-4 text-[17px] font-semibold text-ink transition-colors hover:border-warn disabled:opacity-50"
            >
              {spellGrams(toLatin(option))}
            </button>
          ))}
        </div>
      ) : (
        line.quantity === null && (
          <form onSubmit={submit} className="mt-3 flex max-w-xs gap-2">
            <input
              inputMode="numeric"
              pattern="[0-9]*"
              value={typed}
              onChange={(event) => setTyped(event.target.value.replace(/\D/g, ""))}
              placeholder={t("How many {unit}", { unit: line.unit })}
              aria-label={`${lineName(line)}: ${t("How many {unit}", { unit: line.unit })}`}
              className={inputClass}
            />
            <Button type="submit" variant="secondary" disabled={busy || typed === ""}>
              {t("OK")}
            </Button>
          </form>
        )
      )}
      <p className="mt-2.5 text-sm text-ink-2">{t("Answer by voice or tap")}</p>
    </section>
  );
}
