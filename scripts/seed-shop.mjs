/**
 * The demo shop's own stock, its selling prices, and sales to its customers.
 * Made up, but it adds up: from four months ago, every delivery of the seeded
 * orders goes in and every week's sales go out, so each item's history explains
 * what is in the shop now. Yesterday and today have ordinary customers' bills
 * and a little loss, so the day's accounts have something to show.
 *
 * Amul Butter is finished, so that asking for it shows what the app does then.
 *
 * Runs only while the shop has no stock: once there is any, nothing is changed.
 * Needs the past orders (npm run seed:orders).
 *
 *   npm run seed:shop
 */
import { SHOP_ID, addDays, at, database, fail, findItem, idFor, money, monthOf, today, weekdayOf } from "./lib.mjs";

const db = database();

const there = await db.from("shop_items").select("id").eq("shop_id", SHOP_ID).limit(1);
if (there.error) fail("stock lookup", there.error);
if (there.data.length > 0) {
  console.log("The shop has its stock already: nothing changed.");
  process.exit(0);
}

const NOW = Date.now();
const day = today();
const FROM = monthOf(day, -4);

const history = await db
  .from("orders")
  .select(
    "id, confirmed_at, order_lines(received_quantity, unit_price, units_per, catalogue_items(id, product_key, brand, name, variant, pack_size, unit, case_size, box_size))",
  )
  .eq("shop_id", SHOP_ID)
  .not("confirmed_at", "is", null)
  .gte("confirmed_at", at(FROM, 0))
  .order("confirmed_at")
  .limit(1000);
if (history.error) fail("order history", history.error);

// Two prices the spoken examples use; the rest are the agency's rate and a margin.
const PRICES = { Sugar: 45, "Tata Salt": 28 };
const priceFor = (name, rate) => PRICES[name] ?? Math.max(Math.ceil(rate + 0.5), Math.round(rate * 1.12));

const items = new Map(); // product key -> item
const moves = [];
const deliveries = [];
for (const order of history.data) {
  for (const line of order.order_lines) {
    const row = line.catalogue_items;
    if (!row || line.received_quantity === null) continue;
    const key = row.product_key ?? row.id;
    const units = Number(line.received_quantity) * Number(line.units_per);
    const item = items.get(key) ?? {
      key, row, rate: Number(line.unit_price), bought: 0, quantity: 0,
      id: idFor(`stock:${key}`), label: [row.name, row.variant, row.pack_size].filter(Boolean).join(" "),
    };
    item.bought += units;
    item.rate = Number(line.unit_price);
    items.set(key, item);
    deliveries.push({ when: order.confirmed_at, item, units, order: order.id });
  }
}
// Kept, but never ordered through the app yet.
for (const [name, pack, variant, count] of [
  ["Maggi 2-Minute Noodles", "70 g", "Masala", 40],
  ["Amul Butter", "500 g", "", 6],
  ["Aashirvaad Salt", "1 kg", "", 12],
  ["Rice", "", "Sona Masoori", 30],
]) {
  const { row, rate } = findItem("sharma", name, pack, variant);
  items.set(row.code, {
    key: row.code, rate, bought: 0, quantity: 0, opening: count, id: idFor(`stock:${row.code}`),
    label: [name, variant, pack].filter(Boolean).join(" "),
    row: { ...row, case_size: Number(row.case_size) || null, box_size: Number(row.box_size) || null },
  });
}

const move = (item, change, reason, when, more = {}) => {
  item.quantity = Math.round((item.quantity + change) * 1000) / 1000;
  moves.push({
    shop_id: SHOP_ID, shop_item_id: item.id, change, quantity_after: item.quantity, reason,
    unit_cost: item.rate, order_id: null, bill_id: null, created_at: when, ...more,
  });
};

const bills = [];
const billLines = [];
/** A closed bill for what is there of each item asked for. */
function sell(name, when, method, wanted) {
  const id = idFor(`bill:${name}`);
  const lines = wanted
    .map(([item, asked]) => ({ item, quantity: Math.min(asked, item.quantity) }))
    .filter((line) => line.quantity > 0);
  if (lines.length === 0) return;
  let total = 0;
  lines.forEach(({ item, quantity }, index) => {
    const price = priceFor(item.row.name, item.rate);
    total += money(quantity * price);
    billLines.push({
      bill_id: id, line_index: index, shop_item_id: item.id, label: item.label, asked: quantity, quantity,
      unit: item.row.unit, selling_price: price, unit_cost: item.rate,
    });
    move(item, -quantity, "sale", when, { bill_id: id });
  });
  bills.push({
    id, shop_id: SHOP_ID, status: "closed", payment_method: method, total: money(total), created_at: when, closed_at: when,
  });
}

let week = 0;
const monthly = (item) => item.bought / 4;
/** A week's sales: a share of what is ordered in a month, and never the last of it. */
const weekly = (item) => {
  const usual = item.opening ? 1 : Math.round((monthly(item) / 4.35) * (week % 2 === 0 ? 1.05 : 0.95));
  return Math.max(0, Math.min(usual, Math.floor(item.quantity - (item.opening ? item.opening / 2 : monthly(item) * 0.25))));
};
const all = [...items.values()];
for (const item of all) move(item, item.opening ?? Math.round(monthly(item) * 0.4), "opening", at(FROM, 8));

// Week by week: what arrived, then what was sold. The last two days are sold below.
let arrived = 0;
for (let on = FROM; on < addDays(day, -1); on = addDays(on, 1)) {
  const evening = at(on, 21);
  while (arrived < deliveries.length && deliveries[arrived].when < evening) {
    const { item, units, when, order } = deliveries[arrived++];
    move(item, units, "delivery", when, { order_id: order });
  }
  // Nothing has been ordered yet this month, so nothing but the last two days is sold from it.
  if (weekdayOf(on) !== 0 || on >= monthOf(day)) continue;
  week += 1;
  for (let part = 0; part < 4; part++) {
    const chunk = all.filter((_, index) => index % 4 === part);
    sell(`week-${on}-${part}`, at(on, 18 + part), part % 2 === 0 ? "cash" : "online",
      chunk.map((item) => [item, weekly(item)]));
  }
}

const find = (label) => {
  const item = all.find((one) => one.label.startsWith(label));
  if (!item) throw new Error(`Not in the demo stock: ${label}`);
  return item;
};
const SMALL = [
  ["cash", [["Sugar", 2], ["Tata Salt", 1], ["Red Label Tea", 1]]],
  ["cash", [["Amul Taaza Milk", 4], ["Britannia Bread", 1]]],
  ["online", [["Aashirvaad Atta", 1], ["Fortune Oil", 2], ["Toor Dal", 2]]],
  ["cash", [["Parle-G", 5], ["Kurkure", 3], ["Cadbury Dairy Milk", 4]]],
  ["online", [["Surf Excel Easy Wash", 1], ["Vim Dishwash Bar", 2], ["Lux Soap", 3]]],
  ["cash", [["Amul Masti Dahi", 2], ["Sugar", 1.5], ["Haldiram's Bhujia Sev", 1]]],
  ["cash", [["Colgate Strong Teeth", 1], ["Dettol Soap", 2], ["Maggi 2-Minute Noodles", 6]]],
];
const started = Date.parse(at(day, 0));
for (const [which, share] of [["yesterday", 1], ["today", 0]]) {
  SMALL.forEach(([method, wanted], index) => {
    const when =
      share === 1
        ? at(addDays(day, -1), 9 + index * 1.5)
        : new Date(started + ((NOW - started) * (index + 1)) / (SMALL.length + 2)).toISOString(); // always before now
    sell(`${which}-${index}`, when, method, wanted.map(([label, count]) => [find(label), which === "today" ? count : count * 2]));
  });
}
// The last of the butter was sold, and two milk packets leaked.
const lately = new Date(started + (NOW - started) * 0.9).toISOString();
const butter = find("Amul Butter 100 g");
sell("butter", at(addDays(day, -1), 20), "cash", [[butter, butter.quantity]]);
const milk = find("Amul Taaza Milk");
if (milk.quantity >= 2) move(milk, -2, "damaged", lately);
moves.sort((a, b) => (Date.parse(a.created_at) < Date.parse(b.created_at) ? -1 : 1));
// The quantities after each change, in the order they happened.
const running = new Map();
for (const one of moves) {
  const after = Math.round(((running.get(one.shop_item_id) ?? 0) + one.change) * 1000) / 1000;
  running.set(one.shop_item_id, after);
  one.quantity_after = after;
}

const insert = async (table, rows) => {
  for (let i = 0; i < rows.length; i += 500) {
    const saved = await db.from(table).insert(rows.slice(i, i + 500));
    if (saved.error) fail(`${table} insert`, saved.error);
  }
};
await insert("shop_items", all.map((item) => {
  const low = Math.max(2, Math.round((monthly(item) || item.opening || 0) / 8));
  return {
    id: item.id, shop_id: SHOP_ID, product_key: item.key, label: item.label, brand: item.row.brand || null,
    // Every demo product is sold by the piece, packet or kg.
    unit: item.row.unit, case_size: item.row.case_size, box_size: item.row.box_size,
    quantity: item.quantity, selling_price: priceFor(item.row.name, item.rate), average_cost: item.rate,
    low_level: low, low_since: item.quantity <= low ? lately : null, counted: true,
  };
}));
await insert("bills", bills);
await insert("bill_lines", billLines);
await insert("stock_moves", moves);
console.log(`Shop stock: ${all.length} items, ${bills.length} bills, ${moves.length} changes.`);
