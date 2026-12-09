"use client";

import { useState, type FormEvent } from "react";
import { send, useAutoReload, useResource } from "@/lib/client/api";
import { dayText, exactRupees, localDay, whenText } from "@/lib/client/format";
import { useT } from "@/lib/i18n";
import type { PaymentEntry, PayState, Side } from "@/lib/payments/ledger";
import type { Account } from "@/lib/payments/store";
import { ReceiptIcon } from "./icons";
import { Button, Card, EmptyState, Field, LoadError, PageHeader, Pill, SectionTitle, Skeleton, inputClass } from "./ui";

/**
 * The payment record, the same on both sites: what each shop owes each agency,
 * every order's payment, and every entry. The app only keeps the record; it
 * moves no money.
 */

const PAY: Record<PayState, { label: string; tone: "danger" | "warn" | "brand" }> = {
  unpaid: { label: "Unpaid", tone: "danger" },
  part: { label: "Part paid", tone: "warn" },
  paid: { label: "Paid", tone: "brand" },
};

export function PayPill({ state }: { state: PayState }) {
  const t = useT();
  return <Pill tone={PAY[state].tone}>{t(PAY[state].label)}</Pill>;
}

const decimal = (text: string) => text.replace(/[^\d.]/g, "");

type Save = (method: "POST", path: string, body: unknown) => Promise<boolean>;

/** A payment, or once the opening balance, with one agency or shop. */
function EntryForm({ account, side, save, onDone }: { account: Account; side: Side; save: Save; onDone: () => void }) {
  const t = useT();
  const [kind, setKind] = useState<"payment" | "opening">("payment");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"cash" | "online">("cash");
  const [day, setDay] = useState(localDay());
  const [orderId, setOrderId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const unpaid = account.orders.filter((order) => order.left > 0);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const saved = await save("POST", `/api/${side === "shop" ? "store" : "distributor"}/payments`, {
      with: account.id,
      kind,
      amount: Number(amount),
      method: kind === "payment" ? method : null,
      paid_on: day,
      order_id: kind === "payment" && orderId ? orderId : null,
      note: note.trim() === "" ? null : note,
    });
    setBusy(false);
    if (saved) onDone();
  }

  return (
    <form onSubmit={submit} className="space-y-4 border-b border-line bg-surface-2 px-4 py-4 lg:px-6">
      {!account.has_opening && (
        <div role="group" aria-label={t("What to record")} className="flex flex-wrap gap-2">
          {(["payment", "opening"] as const).map((one) => (
            <Button
              key={one}
              size="sm"
              variant={kind === one ? "primary" : "secondary"}
              aria-pressed={kind === one}
              onClick={() => setKind(one)}
            >
              {one === "payment" ? t("A payment") : t("Old balance, once")}
            </Button>
          ))}
        </div>
      )}
      {kind === "opening" && (
        <p className="text-sm text-ink-2">{t("What the shop already owed before using this app.")}</p>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label={t("Amount (₹)")}>
          <input
            className={inputClass}
            inputMode="decimal"
            required
            value={amount}
            onChange={(event) => setAmount(decimal(event.target.value))}
          />
        </Field>
        <Field label={t("Date")}>
          <input
            type="date"
            className={inputClass}
            max={localDay()}
            required
            value={day}
            onChange={(event) => setDay(event.target.value)}
          />
        </Field>
        {kind === "payment" && (
          <>
            <Field label={t("How it was paid")}>
              <select
                className={inputClass}
                value={method}
                onChange={(event) => setMethod(event.target.value === "online" ? "online" : "cash")}
              >
                <option value="cash">{t("Cash")}</option>
                <option value="online">{t("Online")}</option>
              </select>
            </Field>
            <Field label={t("For which order")}>
              <select
                className={inputClass}
                value={orderId}
                onChange={(event) => {
                  setOrderId(event.target.value);
                  const order = unpaid.find((one) => one.id === event.target.value);
                  if (order && amount === "") setAmount(String(order.left));
                }}
              >
                <option value="">{t("No one order, or an advance")}</option>
                {unpaid.map((order) => (
                  <option key={order.id} value={order.id}>
                    {whenText(order.sent_at, t.lang)} · {t("{amount} left", { amount: exactRupees(order.left) })}
                  </option>
                ))}
              </select>
            </Field>
          </>
        )}
      </div>
      <Field label={t("Note (optional)")}>
        <input className={inputClass} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={busy || !(Number(amount) > 0) || day === ""}>
          {t("Save")}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t("Cancel")}
        </Button>
        <span className="text-sm text-ink-3">
          {t("It counts once {name} confirms it.", { name: account.name })}
        </span>
      </div>
    </form>
  );
}

const KIND_LABEL = { payment: "Payment", opening: "Old balance", correction: "Correction" } as const;

function EntryRow({ entry, account, side, save }: { entry: PaymentEntry; account: Account; side: Side; save: Save }) {
  const t = useT();
  const [right, setRight] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = entry.recorded_by === side;
  const path = `/api/${side === "shop" ? "store" : "distributor"}/payments/${entry.id}`;
  const original = entry.corrects ? account.entries.find((one) => one.id === entry.corrects) : null;
  const beingCorrected = account.entries.some((one) => one.corrects === entry.id && one.status === "waiting");

  async function post(body: unknown) {
    setBusy(true);
    if (await save("POST", path, body)) setRight(null);
    setBusy(false);
  }

  return (
    <li className="border-b border-line px-4 py-3 last:border-b-0 lg:px-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">
            {t(KIND_LABEL[entry.kind])}
            {entry.method && ` · ${t(entry.method === "cash" ? "Cash" : "Online")}`}
          </p>
          <p className="text-sm text-ink-3">
            {dayText(entry.paid_on, t.lang)} · {mine ? t("recorded by you") : t("recorded by {name}", { name: account.name })}
            {original && ` · ${t("corrects {amount}", { amount: exactRupees(original.amount) })}`}
          </p>
          {entry.note && <p className="text-sm text-ink-2">“{entry.note}”</p>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span
            className={`font-semibold tabular-nums ${entry.status === "rejected" ? "text-ink-3 line-through" : ""}`}
          >
            {entry.kind === "correction" && entry.amount > 0 ? "+" : ""}
            {exactRupees(entry.amount)}
          </span>
          {entry.status === "waiting" && <Pill tone="warn">{t("Waiting to be confirmed")}</Pill>}
          {entry.status === "rejected" && <Pill tone="danger">{t("Not agreed")}</Pill>}
        </div>
      </div>
      {entry.status === "waiting" && !mine && (
        <div className="mt-2 flex gap-2">
          <Button size="sm" disabled={busy} onClick={() => post({ confirm: true })}>
            {t("Confirm")}
          </Button>
          <Button size="sm" variant="danger" disabled={busy} onClick={() => post({ confirm: false })}>
            {t("Not right")}
          </Button>
        </div>
      )}
      {entry.status === "confirmed" && entry.kind !== "correction" && !beingCorrected && (
        <div className="mt-1">
          {right === null ? (
            <button
              type="button"
              className="text-sm font-semibold text-brand hover:underline"
              onClick={() => setRight(String(entry.amount))}
            >
              {t("Correct the amount")}
            </button>
          ) : (
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void post({ correct: Number(right) });
              }}
            >
              <input
                className={`${inputClass} max-w-32`}
                inputMode="decimal"
                aria-label={t("The right amount")}
                value={right}
                onChange={(event) => setRight(decimal(event.target.value))}
              />
              <Button size="sm" type="submit" disabled={busy || right === "" || Number(right) === entry.amount}>
                {t("Save")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setRight(null)}>
                {t("Cancel")}
              </Button>
            </form>
          )}
        </div>
      )}
    </li>
  );
}

const SHOWN = 12;

function AccountDetail({ account, side, save }: { account: Account; side: Side; save: Save }) {
  const t = useT();
  const [adding, setAdding] = useState(false);
  const [all, setAll] = useState(false);
  const counted = account.orders.filter((order) => order.confirmed_at !== null || order.paid > 0);
  return (
    <Card as="section" className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-4 lg:px-6">
        <div>
          <h2 className="text-xl font-bold">{account.name}</h2>
          <p className="text-sm text-ink-2">
            {account.balance < 0
              ? t("Paid in advance")
              : side === "shop"
                ? t("You owe")
                : t("The shop owes you")}
          </p>
          <p className="text-[32px] font-bold leading-tight tabular-nums">{exactRupees(Math.abs(account.balance))}</p>
        </div>
        {!adding && <Button onClick={() => setAdding(true)}>{t("Record a payment")}</Button>}
        <dl className="flex w-full flex-wrap gap-x-6 gap-y-1 text-sm text-ink-2">
          {account.opening !== 0 && (
            <div className="flex gap-1.5">
              <dt>{t("Old balance")}</dt>
              <dd className="font-semibold tabular-nums">{exactRupees(account.opening)}</dd>
            </div>
          )}
          <div className="flex gap-1.5">
            <dt>{t("Goods received")}</dt>
            <dd className="font-semibold tabular-nums">{exactRupees(account.goods)}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt>{t("Paid")}</dt>
            <dd className="font-semibold tabular-nums">{exactRupees(account.paid)}</dd>
          </div>
          {account.disputed > 0 && (
            <div className="flex gap-1.5 text-danger">
              <dt>{t("In question, not counted")}</dt>
              <dd className="font-semibold tabular-nums">{exactRupees(account.disputed)}</dd>
            </div>
          )}
          {account.waiting !== 0 && (
            <div className="flex gap-1.5 text-warn">
              <dt>{t("Waiting to be confirmed")}</dt>
              <dd className="font-semibold tabular-nums">{exactRupees(account.waiting)}</dd>
            </div>
          )}
        </dl>
      </div>
      {adding && <EntryForm account={account} side={side} save={save} onDone={() => setAdding(false)} />}

      <div className="px-4 pt-4 lg:px-6">
        <SectionTitle>{t("Orders")}</SectionTitle>
      </div>
      {counted.length === 0 ? (
        <p className="px-4 pb-4 text-[15px] text-ink-3 lg:px-6">{t("Nothing received yet.")}</p>
      ) : (
        <ul className="border-b border-line">
          {(all ? counted : counted.slice(0, SHOWN)).map((order) => (
            <li
              key={order.id}
              className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 last:border-b-0 lg:px-6"
            >
              <span className="min-w-0">
                <span className="block font-medium">{whenText(order.sent_at, t.lang)}</span>
                <span className="block text-sm tabular-nums text-ink-3">
                  {t("{payable} to pay · {paid} paid", {
                    payable: exactRupees(order.payable),
                    paid: exactRupees(order.paid),
                  })}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {order.left > 0 && (
                  <span className="text-sm font-semibold tabular-nums">
                    {t("{amount} left", { amount: exactRupees(order.left) })}
                  </span>
                )}
                <PayPill state={order.state} />
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="px-4 pt-4 lg:px-6">
        <SectionTitle>{t("All entries")}</SectionTitle>
      </div>
      {account.entries.length === 0 ? (
        <p className="px-4 pb-4 text-[15px] text-ink-3 lg:px-6">{t("No payment has been recorded yet.")}</p>
      ) : (
        <ul>
          {(all ? account.entries : account.entries.slice(0, SHOWN)).map((entry) => (
            <EntryRow key={entry.id} entry={entry} account={account} side={side} save={save} />
          ))}
        </ul>
      )}
      {!all && (counted.length > SHOWN || account.entries.length > SHOWN) && (
        <div className="border-t border-line p-3 text-center">
          <Button variant="ghost" onClick={() => setAll(true)}>
            {t("Show everything")}
          </Button>
        </div>
      )}
    </Card>
  );
}

export function PaymentsScreen({ side }: { side: Side }) {
  const t = useT();
  const resource = useResource<{ accounts: Account[] }>(
    `/api/${side === "shop" ? "store" : "distributor"}/payments`,
  );
  useAutoReload(resource.reload, 20_000);
  const [chosen, setChosen] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  // Whoever owes the most comes first on the agency's screen; the shop keeps its own order of agencies.
  const accounts = [...(resource.data?.accounts ?? [])];
  if (side === "distributor") accounts.sort((a, b) => b.balance - a.balance);
  const current = accounts.find((account) => account.id === chosen) ?? accounts[0];

  const save: Save = async (method, path, body) => {
    const result = await send<{ accounts: Account[] }>(method, path, body);
    setFailed(!result.ok);
    if (result.ok) resource.setData(result.data);
    else resource.reload();
    return result.ok;
  };

  return (
    <>
      <PageHeader
        title={t("Payments")}
        subtitle={t("A record of what is owed and paid. No money is moved here.")}
      />
      {failed && (
        <p role="alert" className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-[15px] font-medium text-danger">
          {t("That could not be saved. Check it and try again.")}
        </p>
      )}
      {resource.error && !resource.data ? (
        <LoadError onRetry={resource.reload} />
      ) : !resource.data ? (
        <Skeleton className="h-64" />
      ) : !current ? (
        <Card>
          <EmptyState icon={<ReceiptIcon size={26} />} title={t("Nothing to show yet")} />
        </Card>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {accounts.map((account) => (
              <button
                key={account.id}
                type="button"
                aria-pressed={account.id === current.id}
                onClick={() => setChosen(account.id)}
                className={`rounded-2xl border px-4 py-3.5 text-left shadow-card transition-colors ${
                  account.id === current.id ? "border-brand bg-brand-soft/60" : "border-line bg-surface hover:bg-surface-2"
                }`}
              >
                <span className="block truncate font-semibold">{account.name}</span>
                <span className="block text-2xl font-bold tabular-nums">{exactRupees(Math.abs(account.balance))}</span>
                <span className="block text-sm text-ink-3">
                  {account.balance < 0 ? t("paid in advance") : t("to be paid")}
                </span>
              </button>
            ))}
          </div>
          <AccountDetail key={current.id} account={current} side={side} save={save} />
        </div>
      )}
    </>
  );
}
