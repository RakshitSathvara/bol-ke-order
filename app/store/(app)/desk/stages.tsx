"use client";

import Link from "next/link";
import { CheckIcon, ClockIcon, MicIcon, PlusIcon } from "@/components/icons";
import { Button, Card, buttonClass } from "@/components/ui";
import type { OrderView } from "@/domain/schema";
import { rupees } from "@/lib/client/format";
import { signOut } from "@/lib/client/session";
import type { ShopInfo } from "@/lib/shop/types";
import { useT } from "@/lib/i18n";
import { toLatin } from "@/lib/i18n/latin";
import { DistributorDot, LineRow } from "./LineRow";
import { EXAMPLES, NOTICE, counted } from "./text";

/**
 * The order page's states (Plan 03, step 6): home, listening, review and
 * sent. Listening is drawn by OrderDesk; the other three are here.
 */

/** Which of the two keys this server is missing. */
export type MissingKeys = { speechOff: boolean; parsingOff: boolean };

/** Voice or order understanding is off on this server: say which key is missing, and what still works. */
export function ServiceWarning({ speechOff, parsingOff }: MissingKeys) {
  const t = useT();
  return (
    <div role="status" className="rounded-2xl border border-warn-line bg-warn-soft px-4 py-3 text-left text-[15px] text-warn">
      <p className="font-semibold">{speechOff ? t("Voice is off on this server") : t("Spoken orders won't be understood")}</p>
      <p className="mt-1">
        {speechOff && parsingOff
          ? t("The speech key (SARVAM_API_KEY) and the Claude key (ANTHROPIC_API_KEY) are not set, so the mic will not work.")
          : speechOff
            ? t("The speech key (SARVAM_API_KEY) is not set, so the mic will not work.")
            : t("The Claude key (ANTHROPIC_API_KEY) is not set, so spoken words will not become order lines.")}{" "}
        {t("Everything else works: repeat a past order, change quantities and send.")}{" "}
        <Link href="/store/orders" className="font-semibold underline underline-offset-2">
          {t("Open past orders")}
        </Link>
      </p>
    </div>
  );
}

/**
 * The link that goes with NOTICE.signInAgain. It signs out first: a cookie
 * the server no longer accepts would otherwise send the sign-in page straight
 * back here.
 */
export function SignInAgain({ notice }: { notice: string | null }) {
  const t = useT();
  if (notice !== NOTICE.signInAgain) return null;
  return (
    <button
      type="button"
      onClick={() => void signOut("store")}
      className="ml-1.5 whitespace-nowrap underline underline-offset-2"
    >
      {t("Sign in")}
    </button>
  );
}

/**
 * No distributor has said yes yet (Plan 04, step 7): no mic, since no spoken
 * line could go anywhere. It names who was asked, and who asked the shop.
 */
export function WaitingStage({ info }: { info: ShopInfo }) {
  const t = useT();
  const nobody = info.waiting.length === 0 && info.invited.length === 0 && info.arriving.length === 0;
  return (
    <section className="mx-auto flex min-h-[calc(100dvh-10rem)] max-w-xl flex-col items-center justify-center py-6 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-2xl bg-brand-soft text-brand">
        <ClockIcon size={30} />
      </span>
      <h1 className="mt-5 text-[26px] font-bold leading-tight tracking-tight">{t("No distributor has said yes yet")}</h1>
      <p className="mt-2 max-w-md text-[17px] text-ink-2">{t("The mic opens once a distributor says yes.")}</p>
      <ul className="mt-6 w-full space-y-2 text-left">
        {info.arriving.map((distributor) => (
          <li key={distributor.id} className="rounded-2xl border border-brand/30 bg-brand-soft px-4 py-3 text-[16px] font-semibold text-brand-strong">
            {t("{name} said yes. Their items are coming now.", { name: distributor.name })}
          </li>
        ))}
        {info.waiting.map((distributor) => (
          <li key={distributor.id} className="rounded-2xl border border-line bg-surface px-4 py-3 text-[16px] font-medium">
            {t("Waiting for {name} to answer", { name: distributor.name })}
          </li>
        ))}
        {info.invited.map((distributor) => (
          <li key={distributor.id} className="rounded-2xl border border-info/30 bg-info-soft px-4 py-3 text-[16px] font-medium text-info">
            {t("{name} wants to link with you.", { name: distributor.name })}
          </li>
        ))}
      </ul>
      <Link href="/store/shop" className={`${buttonClass(nobody ? "primary" : "secondary", "lg")} mt-6`}>
        {nobody ? t("Add a distributor") : t("Open the Shop screen")}
      </Link>
    </section>
  );
}

/** Home: one large mic, and what to say. */
export function HomeStage({
  onStart,
  disabled,
  notice,
  warning,
}: {
  onStart: () => void;
  disabled: boolean;
  notice: string | null;
  warning: MissingKeys | null;
}) {
  const t = useT();
  return (
    <section className="mx-auto flex min-h-[calc(100dvh-10rem)] max-w-xl flex-col items-center justify-center py-6 text-center">
      <h1 className="text-[32px] font-bold leading-tight tracking-tight sm:text-4xl">{t("Start speaking")}</h1>
      <p className="mt-2 max-w-md text-[17px] text-ink-2">
        {t("Say your order the way you always do. Each line goes to the right distributor.")}
      </p>
      <button
        type="button"
        onClick={onStart}
        disabled={disabled}
        aria-label={t("Start the mic")}
        className="mt-8 grid h-40 w-40 place-items-center rounded-full bg-brand-vivid text-on-brand-vivid shadow-pop ring-8 ring-brand-soft transition-transform hover:brightness-95 active:scale-95 disabled:opacity-50"
      >
        <MicIcon size={64} strokeWidth={1.8} />
      </button>
      {notice && (
        <p role="alert" className="mt-5 text-[17px] font-semibold text-danger">
          {t(notice)}
          <SignInAgain notice={notice} />
        </p>
      )}
      {warning && (
        <div className="mt-6 w-full">
          <ServiceWarning {...warning} />
        </div>
      )}
      <div className="mt-8 w-full">
        <p className="text-[13px] font-bold uppercase tracking-wider text-ink-3">{t("Try saying")}</p>
        <ul className="mt-3 flex flex-wrap justify-center gap-2">
          {EXAMPLES.slice(0, 4).map((example) => (
            <li key={example.say} className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-[15px] text-ink-2">
              “{toLatin(example.say)}”
            </li>
          ))}
        </ul>
        <details className="mt-4 text-left">
          <summary className="cursor-pointer text-center text-[15px] font-semibold text-brand">{t("What can I say?")}</summary>
          <ul className="mt-3 space-y-2 rounded-2xl border border-line bg-surface p-4">
            {EXAMPLES.map((example) => (
              <li key={example.say} className="flex items-baseline justify-between gap-3">
                <span className="text-[15px] font-medium">“{toLatin(example.say)}”</span>
                <span className="shrink-0 text-right text-sm text-ink-3">{t(example.does)}</span>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </section>
  );
}

/** Review: the order grouped by distributor, each with its count and value, ready to send. */
export function ReviewStage({
  order,
  summary,
  busy,
  onQuantity,
  onRemove,
  onSendOne,
  onAddMore,
}: {
  order: OrderView;
  /** The readback just spoken; gone once anything changes. */
  summary: string | null;
  busy: boolean;
  onQuantity: (lineIndex: number, quantity: number) => void;
  onRemove: (lineIndex: number) => void;
  onSendOne: (distributorId: string) => void;
  onAddMore: () => void;
}) {
  const t = useT();
  const groups = order.distributors
    .map((distributor, slot) => ({
      distributor,
      tag: { name: distributor.name, slot },
      lines: order.lines
        .map((line, index) => ({ line, index }))
        .filter(({ line }) => line.distributor_id === distributor.id),
    }))
    .filter((group) => group.lines.length > 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight">{t("Check and send")}</h1>
          <p className="mt-0.5 text-[15px] text-ink-2">
            {t(counted(order.lines.length, "itemsValue"), { n: order.lines.length, amount: rupees(order.estimated_total) })}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={onAddMore}>
          <PlusIcon size={16} />
          {t("Add more")}
        </Button>
      </div>

      {summary && (
        <p role="status" className="rounded-2xl bg-info-soft px-4 py-3 text-[17px] font-semibold text-info">
          {toLatin(summary)}
        </p>
      )}

      {groups.map(({ distributor, tag, lines }) => {
        const value = lines.reduce((sum, { line }) => sum + (line.line_total ?? 0), 0);
        // A distributor that filled its catalogue from the shared list may not have priced every item yet.
        const unpriced = lines.some(({ line }) => line.catalogue_item_id && line.line_total === null);
        return (
          <Card as="section" key={distributor.id} className="overflow-hidden">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-2 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <DistributorDot tag={tag} />
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-bold">{distributor.name}</h2>
                  <p className="text-sm text-ink-2">
                    {t(counted(lines.length, "itemsValue"), { n: lines.length, amount: rupees(value) })}
                  </p>
                </div>
              </div>
              {groups.length > 1 && (
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => onSendOne(distributor.id)}>
                  {t("Send only to {name}", { name: distributor.name })}
                </Button>
              )}
            </header>
            {unpriced && (
              <p className="border-b border-line bg-warn-soft px-4 py-2 text-sm font-medium text-warn">
                {t("Some items have no price yet: the total leaves them out.")}
              </p>
            )}
            <ol>
              {lines.map(({ line, index }) => (
                <LineRow
                  key={`${index}-${line.raw_phrase}-${line.catalogue_item_id}`}
                  line={line}
                  index={index}
                  // The group already says whose it is.
                  distributor={null}
                  asking={false}
                  busy={busy}
                  onQuantity={(quantity) => onQuantity(index, quantity)}
                  onRemove={() => onRemove(index)}
                />
              ))}
            </ol>
          </Card>
        );
      })}
    </div>
  );
}

export type SentOrder = { distributor: string; items: number; total: number | null };

/** Sent: where each order went, and what is left. */
export function SentStage({
  orders,
  left,
  onNew,
  onOpenLeft,
}: {
  orders: SentOrder[];
  /** Lines still on the order, when only one distributor's was sent. */
  left: number;
  onNew: () => void;
  onOpenLeft: () => void;
}) {
  const t = useT();
  const title =
    orders.length === 1
      ? t("Order sent to {name}", { name: orders[0].distributor })
      : orders.length === 2
        ? t("Both orders sent")
        : t("All orders sent");
  return (
    <section className="mx-auto flex max-w-md flex-col items-center py-8 text-center">
      <span className="rise grid h-20 w-20 place-items-center rounded-full bg-brand text-on-brand shadow-pop">
        <CheckIcon size={40} strokeWidth={2.2} />
      </span>
      <h1 className="mt-5 text-[28px] font-bold leading-tight tracking-tight">{title}</h1>
      <ul className="mt-6 w-full space-y-2">
        {orders.map((order) => (
          <li
            key={order.distributor}
            className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-left shadow-card"
          >
            <span className="min-w-0">
              <span className="block truncate text-[17px] font-semibold">{order.distributor}</span>
              <span className="block text-sm text-ink-2">{t("In their inbox now")}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block text-[17px] font-bold tabular-nums">{rupees(order.total)}</span>
              <span className="block text-sm text-ink-2">{t(counted(order.items, "items"), { n: order.items })}</span>
            </span>
          </li>
        ))}
      </ul>
      {left > 0 ? (
        <>
          <p className="mt-6 text-[17px] font-semibold text-warn">{t(counted(left, "left"), { n: left })}</p>
          <Button size="lg" className="mt-3 w-full" onClick={onOpenLeft}>
            {t("Open the rest")}
          </Button>
        </>
      ) : (
        <Button size="lg" className="mt-8 w-full" onClick={onNew}>
          <MicIcon size={20} />
          {t("Start a new order")}
        </Button>
      )}
      <Link href="/store/orders" className="mt-4 text-[15px] font-semibold text-brand underline underline-offset-2">
        {t("See them in Orders")}
      </Link>
    </section>
  );
}
