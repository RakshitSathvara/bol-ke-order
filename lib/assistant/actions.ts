import "server-only";
import { DESK_KINDS, type DeskKind, type Understood, type UnderstoodAction } from "@/domain/assistant";
import type { Unit } from "@/domain/schema";
import { accountsFor } from "@/lib/accounts/store";
import { isDay, today } from "@/lib/dates";
import { db } from "@/lib/db";
import { listMonthlyDrafts } from "@/lib/drafts/store";
import { supabaseMatchFn } from "@/lib/match/matcher";
import { pickUnique } from "@/lib/orders/compute";
import { listPending } from "@/lib/orders/pending";
import { getOrder } from "@/lib/orders/store";
import { needsCheck } from "@/lib/orders/steps";
import { checkEntry, listAccounts, recordEntry } from "@/lib/payments/store";
import { listReminders, markTold } from "@/lib/reminders/store";
import { FieldError } from "@/lib/shop/errors";
import { listOrders, type StoreScope } from "@/lib/shop/store";
import { cancelBill, changeBill, closeBill, openBill, type Bill, type BillChange } from "@/lib/stock/bills";
import {
  changeItem,
  checkDelivery,
  isLow,
  keepItem,
  listStock,
  quantityFor,
  removeStock,
  setCount,
  type RemovalReason,
  type ShopItem,
} from "@/lib/stock/store";
import { daySaid, listSaid, monthSaid, onDaySaid, reminderSaid, rupeesSaid, say, word, type SayLang } from "./say";

/**
 * Doing what the shopkeeper meant. The model only chose the actions; here the
 * code checks each one, looks up the real numbers, and stops to ask before a
 * bill is closed, a payment recorded, a delivery accepted or stock thrown
 * away. What belongs to the open agency order is handed to the order page.
 */

/** Something waiting for a yes, with everything needed to do it. */
export type Confirm =
  | { type: "bill_close"; method: "cash" | "online"; total: number }
  | { type: "bill_cancel"; bill_id: string }
  | { type: "stock_remove"; items: { id: string; quantity: number }[]; reason: RemovalReason }
  | { type: "received"; order_id: string }
  | { type: "payment"; distributor_id: string; amount: number; method: "cash" | "online"; day: string };

/** An action on the open agency order, for the order page. */
export type DeskAction = {
  kind: DeskKind;
  words: string;
  /** The whole phrase was this one action. */
  only: boolean;
  distributor_id: string | null;
  option_index: number | null;
  item: string | null;
};

export type AssistantResult = {
  language: SayLang;
  /** Said aloud and shown, in turn. */
  replies: string[];
  /** What a yes will do; empty when nothing is waiting. */
  confirm: Confirm[];
  /** The screen it is about. */
  go: string | null;
  desk: DeskAction[];
  /** His answer to something the order page asked. */
  answer: "yes" | "no" | null;
  /** Something was saved, so open screens reload. */
  changed: boolean;
};

const emptyResult = (language: SayLang): AssistantResult => ({
  language,
  replies: [],
  confirm: [],
  go: null,
  desk: [],
  answer: null,
  changed: false,
});

const trim = (value: number) => String(Math.round(value * 1000) / 1000);

/** The stock in an order that does not move as goods sell, so the model's numbers hold and its cache does too. */
export const numberedStock = async (shopId: string): Promise<ShopItem[]> =>
  (await listStock(shopId)).sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : 0)).slice(0, 400);

/** What a customer can have, and the total: "Sugar और Tata Salt है। Amul Butter खत्म है। कुल 118 रुपये।" */
export function billSaid(lang: SayLang, bill: Bill, only?: ReadonlySet<string>): string[] {
  const lines = bill.lines.filter((line) => !only || only.has(line.id));
  const said: string[] = [];
  const there = lines.filter((line) => line.state === "available");
  if (there.length > 0) said.push(say(lang, "available", { items: listSaid(lang, there.map((line) => line.label)) }));
  for (const line of lines) {
    if (line.state === "available") continue;
    if (line.shop_item_id === null) said.push(say(lang, "not_kept", { item: line.label }));
    else if (line.state === "less") said.push(say(lang, "less", { item: line.label, n: trim(line.quantity), unit: line.unit }));
    else said.push(say(lang, "finished", { item: line.label }));
    if (line.similar) {
      said.push(
        line.similar.selling_price === null
          ? say(lang, "similar_no_price", { item: line.similar.label })
          : say(lang, "similar", { item: line.similar.label, price: rupeesSaid(lang, line.similar.selling_price) }),
      );
    }
  }
  const unpriced = bill.lines.filter((line) => line.quantity > 0 && line.selling_price === null);
  for (const line of unpriced) said.push(say(lang, "no_price", { item: line.label }));
  if (unpriced.length === 0) {
    said.push(bill.lines.length === 0 ? say(lang, "bill_empty") : say(lang, "total", { amount: rupeesSaid(lang, bill.total) }));
  }
  return said;
}

type Context = { scope: StoreScope; stock: ShopItem[]; understood: Understood; result: AssistantResult };

const agencyOf = ({ scope }: Context, action: UnderstoodAction) =>
  action.agency_number === null ? undefined : scope.distributors[action.agency_number - 1];
const itemOf = ({ stock }: Context, item: UnderstoodAction["items"][number]) =>
  item.stock_number === null ? undefined : stock[item.stock_number - 1];

/** The shop's item said by name; one it does not keep yet is found in the agencies' catalogues. */
async function findOrKeep(context: Context, said: UnderstoodAction["items"][number]): Promise<ShopItem | null> {
  const { scope, result } = context;
  const known = itemOf(context, said);
  if (known) return known;
  const ids = scope.distributors.map((one) => one.id);
  const found = await supabaseMatchFn(db(), ids, scope.shopId)(said.name.toLowerCase());
  const winner = pickUnique(found) ?? (found.length === 1 ? found[0] : null);
  if (winner) return keepItem(scope.shopId, ids, winner.catalogue_item_id);
  if (context.understood.question === null) {
    result.replies.push(
      found.length > 0
        ? say(result.language, "which_of", { items: listSaid(result.language, found.slice(0, 3).map((one) => one.label), "or") })
        : say(result.language, "which_item"),
    );
  }
  return null;
}

/** A quantity in the item's own unit, or null after saying why it cannot be. */
function countOf({ result }: Context, item: ShopItem, quantity: number | null, unit: Unit | null): number | null {
  if (quantity === null) {
    result.replies.push(say(result.language, "how_many", { item: item.label }));
    return null;
  }
  try {
    return quantityFor(item, quantity, unit);
  } catch {
    result.replies.push(say(result.language, "unknown_size", { item: item.label, unit: item.unit }));
    return null;
  }
}

const ACTIONS: Record<Exclude<UnderstoodAction["kind"], DeskKind | "yes" | "no" | "unclear">, (context: Context, action: UnderstoodAction) => Promise<void>> = {
  async bill_items(context, action) {
    const { scope, result, understood } = context;
    const lang = result.language;
    const changes: BillChange[] = [];
    for (const said of action.items) {
      const item = itemOf(context, said);
      // Several could be meant, and the question asks which: nothing is guessed onto the bill.
      if (!item && understood.question !== null) continue;
      if (!item) {
        changes.push({ item_id: null, label: said.name, op: said.op, quantity: said.quantity ?? 1 });
        continue;
      }
      const quantity = said.op === "remove" ? 0 : countOf(context, item, said.quantity ?? 1, said.unit);
      if (quantity !== null) changes.push({ item_id: item.id, label: item.label, op: said.op, quantity });
    }
    result.go = "/store/customer";
    const before = changes.length > 0 ? await openBill(scope.shopId) : null;
    const bill = await changeBill(scope.shopId, changes);
    result.changed = true;
    if (action.items.length === 0) {
      result.replies.push(say(lang, "bill_started"));
      return;
    }
    if (changes.length === 0) return;
    const was = new Map(before?.lines.map((line) => [line.id, line.asked]));
    result.replies.push(...billSaid(lang, bill, new Set(bill.lines.filter((line) => was.get(line.id) !== line.asked).map((line) => line.id))));
  },

  async bill_total({ scope, result }) {
    const bill = await openBill(scope.shopId);
    result.replies.push(...(bill ? billSaid(result.language, bill) : [say(result.language, "no_bill")]));
    if (bill) result.go = "/store/customer";
  },

  async bill_pay({ scope, result }, action) {
    const lang = result.language;
    const bill = await openBill(scope.shopId);
    if (!bill) {
      result.replies.push(say(lang, "no_bill"));
      return;
    }
    result.go = "/store/customer";
    const unpriced = bill.lines.some((line) => line.quantity > 0 && line.selling_price === null);
    if (unpriced || !bill.lines.some((line) => line.quantity > 0)) {
      result.replies.push(...billSaid(lang, bill));
      return;
    }
    if (!action.method) {
      result.replies.push(say(lang, "total", { amount: rupeesSaid(lang, bill.total) }), say(lang, "cash_or_online"));
      return;
    }
    askToClose(result, action.method, bill.total);
  },

  async bill_cancel({ scope, result }) {
    const bill = await openBill(scope.shopId);
    if (!bill) {
      result.replies.push(say(result.language, "no_bill"));
      return;
    }
    result.go = "/store/customer";
    result.confirm.push({ type: "bill_cancel", bill_id: bill.id });
    result.replies.push(say(result.language, "confirm_cancel"));
  },

  async stock_check(context, action) {
    const { stock, result, understood } = context;
    const lang = result.language;
    if (action.items.length === 0) {
      const low = stock.filter(isLow).map((item) => item.label);
      result.replies.push(low.length > 0 ? say(lang, "low_items", { items: listSaid(lang, low.slice(0, 6)) }) : say(lang, "nothing_low"));
      result.go = "/store/stock";
      return;
    }
    for (const said of action.items) {
      const item = itemOf(context, said);
      if (!item) {
        if (understood.question === null) result.replies.push(say(lang, "not_kept", { item: said.name }));
        continue;
      }
      result.replies.push(
        !item.counted
          ? say(lang, "not_counted", { item: item.label })
          : item.quantity <= 0
            ? say(lang, "finished", { item: item.label })
            : say(lang, "in_stock", { item: item.label, n: trim(item.quantity), unit: item.unit }),
      );
      if (item.selling_price !== null) result.replies.push(say(lang, "sells_at", { price: rupeesSaid(lang, item.selling_price) }));
    }
  },

  async stock_count(context, action) {
    const { scope, result } = context;
    if (action.items.length === 0) result.replies.push(say(result.language, "which_item"));
    for (const said of action.items) {
      const item = await findOrKeep(context, said);
      const count = item && countOf(context, item, said.quantity, said.unit);
      if (!item || count === null) continue;
      const saved = await setCount(scope.shopId, item.id, count);
      result.changed = true;
      result.replies.push(say(result.language, "counted", { item: saved.label, n: trim(saved.quantity), unit: saved.unit }));
    }
    result.go = "/store/stock";
  },

  async stock_remove(context, action) {
    const { result, understood } = context;
    const lang = result.language;
    const items: { id: string; quantity: number }[] = [];
    const names: string[] = [];
    if (action.items.length === 0 && understood.question === null) result.replies.push(say(lang, "which_item"));
    for (const said of action.items) {
      const item = itemOf(context, said);
      if (!item) {
        if (understood.question === null) result.replies.push(say(lang, "not_kept", { item: said.name }));
        continue;
      }
      const quantity = countOf(context, item, said.quantity, said.unit);
      if (quantity === null || quantity === 0) continue;
      if (quantity > item.quantity) {
        result.replies.push(say(lang, "not_enough", { item: item.label }));
        continue;
      }
      items.push({ id: item.id, quantity });
      names.push(`${item.label} ${trim(quantity)} ${item.unit}`);
    }
    result.go = "/store/stock";
    if (items.length === 0) return;
    if (!action.reason) {
      result.replies.push(say(lang, "why_removed"));
      return;
    }
    result.confirm.push({ type: "stock_remove", items, reason: action.reason });
    result.replies.push(say(lang, "confirm_remove", { items: listSaid(lang, names), reason: word(lang, action.reason) }));
  },

  async stock_price(context, action) {
    const { scope, result, understood } = context;
    const lang = result.language;
    if (action.items.length === 0 && understood.question === null) result.replies.push(say(lang, "which_item"));
    for (const said of action.items) {
      const item = itemOf(context, said);
      if (!item) {
        if (understood.question === null) result.replies.push(say(lang, "not_kept", { item: said.name }));
        continue;
      }
      if (said.price === null || !(said.price > 0)) {
        result.replies.push(say(lang, "what_price", { item: item.label }));
        continue;
      }
      const saved = await changeItem(scope.shopId, item.id, { selling_price: said.price });
      result.changed = true;
      result.replies.push(say(lang, "price_set", { item: saved.label, price: rupeesSaid(lang, saved.selling_price ?? 0) }));
    }
    // A price given for the open bill changes its total, which he is waiting to hear.
    const bill = result.changed ? await openBill(scope.shopId) : null;
    if (bill && bill.lines.length > 0) result.replies.push(...billSaid(lang, bill, new Set()));
  },

  async day_accounts({ scope, result }, action) {
    const lang = result.language;
    const now = today();
    const day = isDay(action.day) && action.day <= now ? action.day : now;
    const accounts = await accountsFor(scope.shopId, day);
    const said = daySaid(lang, day, now);
    const rupees = (amount: number) => rupeesSaid(lang, amount);
    result.go = `/store/accounts?day=${day}`;
    if (accounts.bills === 0 && accounts.loss === 0) result.replies.push(say(lang, "accounts_none", { day: said }));
    else {
      result.replies.push(
        say(lang, "accounts_sales", { day: said, total: rupees(accounts.sales.total), cash: rupees(accounts.sales.cash), online: rupees(accounts.sales.online) }),
        say(lang, "accounts_cost", { cost: rupees(accounts.cost.total) }),
        say(lang, "accounts_profit", { profit: rupees(accounts.profit.total), cash: rupees(accounts.profit.cash), online: rupees(accounts.profit.online) }),
        say(lang, "accounts_day", { loss: rupees(accounts.loss), day_profit: rupees(accounts.day_profit) }),
        say(lang, "accounts_note"),
      );
    }
    if (accounts.agency_payments.total > 0) result.replies.push(say(lang, "accounts_paid", { amount: rupees(accounts.agency_payments.total) }));
  },

  async day_losses({ scope, result }, action) {
    const lang = result.language;
    const now = today();
    const day = isDay(action.day) && action.day <= now ? action.day : now;
    const accounts = await accountsFor(scope.shopId, day);
    const said = daySaid(lang, day, now);
    result.go = `/store/accounts?day=${day}`;
    if (accounts.losses.length === 0) {
      result.replies.push(say(lang, "losses_none", { day: said }));
      return;
    }
    for (const loss of accounts.losses) {
      result.replies.push(
        say(lang, "losses_line", { item: loss.label, n: trim(loss.quantity), reason: word(lang, loss.reason), value: rupeesSaid(lang, loss.value) }),
      );
    }
    result.replies.push(say(lang, "losses_total", { day: said, loss: rupeesSaid(lang, accounts.loss) }));
  },

  async reminders({ scope, result }) {
    const { now } = await listReminders(scope);
    result.go = "/store/dashboard";
    result.replies.push(
      ...(now.length > 0
        ? now.map((reminder) => reminderSaid(result.language, reminder, today()))
        : [say(result.language, "nothing_today")]),
    );
    await markTold(scope.shopId, now.flatMap((reminder) => reminder.keys));
  },

  async suggestions({ scope, result }) {
    const lang = result.language;
    const drafts = (await listMonthlyDrafts(scope)).filter((draft) => draft.status === "ready");
    result.go = "/store/monthly";
    if (drafts.length === 0) {
      result.replies.push(say(lang, "no_draft"));
      return;
    }
    result.replies.push(say(lang, "month", { month: monthSaid(lang, drafts[0].month) }));
    for (const draft of drafts) {
      const wanted = draft.lines.filter((line) => line.selected);
      if (wanted.length === 0) continue;
      // The ones that matter most are those that cost most.
      const main = [...wanted].sort((a, b) => (b.total ?? 0) - (a.total ?? 0)).slice(0, 3);
      result.replies.push(
        say(lang, "suggest", {
          agency: draft.distributor.name,
          n: wanted.length,
          items: listSaid(lang, main.map((line) => `${line.label} ${trim(line.quantity)} ${line.unit}`)),
        }),
      );
    }
    result.replies.push(say(lang, "check_draft"));
  },

  async pending_orders({ scope, result }, action) {
    const lang = result.language;
    const items = await listPending(scope.shopId, scope.distributors);
    const offersSaid = (item: (typeof items)[number]) =>
      item.offers.map((offer) => (offer.rate === null ? offer.distributor_name : `${offer.distributor_name} ${rupeesSaid(lang, offer.rate)}`)).join(", ");
    const asked = action.items[0];
    if (asked) {
      // He names one: by the words of its name, whichever of them he used.
      const words = asked.name.toLowerCase().split(/\s+/).filter(Boolean);
      const score = (name: string) => words.filter((one) => name.toLowerCase().includes(one)).length;
      const named = [...items].sort((a, b) => score(b.name) - score(a.name))[0];
      if (named && score(named.name) > 0) {
        result.replies.push(
          named.offers.length > 0
            ? say(lang, "back", { item: named.name, offers: offersSaid(named) })
            : say(lang, "pending_waiting", { items: named.name }),
        );
      } else result.replies.push(say(lang, "pending_not_on", { item: asked.name }));
      return;
    }
    result.go = "/store/pending";
    if (items.length === 0) result.replies.push(say(lang, "pending_none"));
    for (const item of items.filter((one) => one.offers.length > 0).slice(0, 5)) {
      result.replies.push(say(lang, "back", { item: item.name, offers: offersSaid(item) }));
    }
    const waiting = items.filter((item) => item.offers.length === 0).map((item) => item.name);
    if (waiting.length > 0) result.replies.push(say(lang, "pending_waiting", { items: listSaid(lang, waiting.slice(0, 5)) }));
  },

  async order_status(context, action) {
    const { scope, result } = context;
    const lang = result.language;
    const agency = agencyOf(context, action);
    const open = (await listOrders(scope)).filter(
      (order) =>
        (order.status === "sent" || order.status === "accepted" || order.status === "dispatched" || needsCheck(order)) &&
        (!agency || order.distributor_name === agency.name),
    );
    if (open.length === 0) {
      result.replies.push(say(lang, "status_none"));
      return;
    }
    for (const order of open.slice(0, 5)) {
      const day = order.expected_date ? onDaySaid(lang, order.expected_date, today()) : word(lang, "soon");
      const values = { agency: order.distributor_name ?? "", day };
      if (order.status === "delivered") result.replies.push(say(lang, "status_delivered", values));
      else if (order.status === "sent") result.replies.push(say(lang, "status_sent", values));
      else if (order.expected_date && order.expected_date < today()) {
        result.replies.push(say(lang, "late", { ...values, day: daySaid(lang, order.expected_date, today()) }));
      } else result.replies.push(say(lang, order.status === "dispatched" ? "status_dispatched" : "status_accepted", values));
    }
  },

  async delivery_received(context, action) {
    const { scope, result } = context;
    const lang = result.language;
    const agency = agencyOf(context, action);
    const waiting = (await listOrders(scope)).filter((order) => needsCheck(order) && (!agency || order.distributor_name === agency.name));
    if (waiting.length === 0) {
      result.replies.push(say(lang, "no_delivery"));
      return;
    }
    if (new Set(waiting.map((order) => order.distributor_name)).size > 1) {
      result.replies.push(say(lang, "which_agency", { items: listSaid(lang, waiting.map((order) => order.distributor_name ?? ""), "or") }));
      return;
    }
    const order = waiting[waiting.length - 1]; // the oldest first
    result.go = `/store/orders?order=${order.id}`;
    if (action.items.length > 0) {
      result.replies.push(say(lang, "received_problem"));
      return;
    }
    const detail = await getOrder(scope.shopId, order.id);
    const arrived = detail.lines.filter((line) => (line.accepted_quantity ?? line.quantity ?? 0) > 0).length;
    result.confirm.push({ type: "received", order_id: order.id });
    result.replies.push(say(lang, "confirm_received", { agency: order.distributor_name ?? "", n: arrived }));
  },

  async payment(context, action) {
    const { scope, result } = context;
    const lang = result.language;
    result.go = "/store/payments";
    const agency = agencyOf(context, action);
    if (!agency) {
      result.replies.push(say(lang, "which_agency", { items: listSaid(lang, scope.distributors.map((one) => one.name), "or") }));
    } else if (action.amount === null || !(action.amount > 0)) result.replies.push(say(lang, "how_much"));
    else if (!action.method) result.replies.push(say(lang, "cash_or_online"));
    else {
      const day = isDay(action.day) && action.day <= today() ? action.day : today();
      result.confirm.push({ type: "payment", distributor_id: agency.id, amount: action.amount, method: action.method, day });
      result.replies.push(
        say(lang, "confirm_payment", { agency: agency.name, amount: rupeesSaid(lang, action.amount), method: word(lang, action.method) }),
      );
    }
  },

  async balance(context, action) {
    const { scope, result } = context;
    const lang = result.language;
    const agency = agencyOf(context, action);
    for (const account of await listAccounts({ side: "shop", shopId: scope.shopId })) {
      if (agency && account.id !== agency.id) continue;
      const key = account.balance > 0 ? "owes" : account.balance < 0 ? "advance" : "owes_none";
      result.replies.push(say(lang, key, { agency: account.name, amount: rupeesSaid(lang, Math.abs(account.balance)) }));
    }
  },
};

function askToClose(result: AssistantResult, method: "cash" | "online", total: number): void {
  result.confirm.push({ type: "bill_close", method, total });
  result.replies.push(
    say(result.language, "confirm_close", { amount: rupeesSaid(result.language, total), method: word(result.language, method) }),
  );
}

const isDesk = (kind: string): kind is DeskKind => (DESK_KINDS as readonly string[]).includes(kind);

/** Does what was understood. `confirm` is what the app was waiting on a yes for. */
export async function act(scope: StoreScope, stock: ShopItem[], understood: Understood, confirm: Confirm[]): Promise<AssistantResult> {
  const result = emptyResult(understood.language);
  const context: Context = { scope, stock, understood, result };
  for (const action of understood.actions.slice(0, 8)) {
    const { kind } = action;
    if (kind === "unclear") continue;
    if (isDesk(kind)) {
      result.desk.push({
        kind,
        words: action.words,
        only: understood.actions.length === 1,
        distributor_id: agencyOf(context, action)?.id ?? null,
        option_index: action.option_number === null ? null : action.option_number - 1,
        item: action.items[0]?.name ?? null,
      });
    } else if (kind === "yes" || kind === "no") {
      if (confirm.length === 0) result.answer = kind;
      else if (kind === "yes") await carryOut(scope, confirm, result);
      else result.replies.push(say(result.language, "okay_no"));
    } else {
      try {
        await ACTIONS[kind](context, action);
      } catch (error) {
        console.error("assistant: action failed", kind, error instanceof Error ? error.message : "");
        result.replies.push(say(result.language, "failed"));
      }
    }
  }
  if (understood.question) result.replies.push(understood.question.slice(0, 300));
  if (result.replies.length === 0 && result.desk.length === 0 && result.answer === null) {
    result.replies.push(say(result.language, "not_understood"));
  }
  return result;
}

/** Does what he said yes to. Each is checked again here, as it would be from the screen. */
export async function carryOut(scope: StoreScope, confirm: Confirm[], result: AssistantResult): Promise<void> {
  const lang = result.language;
  for (const one of confirm.slice(0, 8)) {
    try {
      if (one.type === "bill_close") {
        const { bill, changed } = await closeBill(scope.shopId, one.method, one.total);
        if (changed) {
          result.replies.push(say(lang, "total_changed"), ...billSaid(lang, bill));
          if (bill.lines.some((line) => line.quantity > 0)) askToClose(result, one.method, bill.total);
        } else {
          result.replies.push(say(lang, "bill_closed", { amount: rupeesSaid(lang, bill.total), method: word(lang, one.method) }));
        }
      } else if (one.type === "bill_cancel") {
        await cancelBill(scope.shopId, one.bill_id);
        result.replies.push(say(lang, "bill_cancelled"));
      } else if (one.type === "stock_remove") {
        for (const item of one.items) await removeStock(scope.shopId, item.id, item.quantity, one.reason);
        result.replies.push(say(lang, "removed"));
      } else if (one.type === "received") {
        await checkDelivery(scope.shopId, one.order_id, undefined);
        result.replies.push(say(lang, "received"));
      } else if (one.type === "payment") {
        const agency = scope.distributors.find((distributor) => distributor.id === one.distributor_id);
        if (!agency) throw new FieldError("with");
        await recordEntry(
          { side: "shop", shopId: scope.shopId },
          checkEntry({ with: agency.id, kind: "payment", amount: one.amount, method: one.method, paid_on: one.day }),
        );
        result.replies.push(say(lang, "payment_saved", { agency: agency.name }));
      }
      result.changed = true;
    } catch (error) {
      console.error("assistant: confirmed action failed", one.type, error instanceof Error ? error.message : "");
      result.replies.push(say(lang, "failed"));
    }
  }
}

export { emptyResult };
