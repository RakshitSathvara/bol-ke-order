/**
 * Six months of past orders for the demo shop, made up but with habits a shop
 * has, so the monthly draft, each agency's inbox, "नया / ज़्यादा / कम" and "वही
 * जो पिछली बार" have something to work with:
 * - Sharma Traders on Mondays for dry goods and on Thursdays for milk;
 * - Gupta Agency on two Saturdays a month for soap and cleaning;
 * - cold drinks and ice cream that follow the summer;
 * - Milkmaid bought only last month, so the draft lists it without choosing it.
 * Some products both agencies stock are left out on purpose: Maggi, for one,
 * has never been ordered, so the app asks who should get it.
 *
 * Two orders are still open: one expected today, and one delivered that the
 * shop has not checked. Older orders are paid; the last ones are not.
 *
 * Safe to run again: an order or a payment already there is left alone, so
 * what was done with them in the app is kept. A new month adds its own orders.
 * Needs the catalogue loaded first (npm run seed:catalogue).
 *
 *   npm run seed:orders
 */
import { catalogueIdForCode } from "../domain/catalogueId.mjs";
import {
  DISTRIBUTORS, SHOP_ID, addDays, at, database, fail, findItem, idFor, money, monthOf, today, unitsPer, weekdayOf,
} from "./lib.mjs";

const db = database();
const NOW = Date.now();
const day = today();
const THIS_MONTH = monthOf(day);

/** How much of a summer product sells in a month of the year; 1 is an ordinary month. */
const SUMMER = [0.5, 1.1, 1.5, 1.9, 2.1, 1.7, 1.1, 1, 1, 0.8, 0.6, 0.5];

// [name, pack, variant, unit, quantity six months ago … last month]. A single number is the same every month.
const summer = (base) => ({ base });
const SHARMA_WEEKS = [
  [
    ["Parle-G", "65 g", "", "carton", [2, 2, 2, 2, 2, 3]],
    ["Tata Salt", "1 kg", "", "packet", [28, 30, 30, 32, 30, 36]],
    ["Sugar", "", "", "kg", [50, 50, 50, 50, 50, 50]],
    ["Aashirvaad Atta", "5 kg", "Whole Wheat", "packet", [8, 8, 9, 9, 10, 10]],
    ["Fortune Oil", "1 litre", "Soyabean", "piece", [12, 12, 12, 12, 12, 14]],
    ["Amul Butter", "100 g", "", "piece", [10, 10, 10, 12, 12, 12]],
  ],
  [
    ["Sugar", "", "", "kg", [40, 40, 40, 40, 40, 45]],
    ["Red Label Tea", "250 g", "", "packet", [10, 10, 10, 12, 12, 14]],
    ["Britannia Good Day", "75 g", "Butter", "carton", 1],
    ["Haldiram's Bhujia Sev", "200 g", "", "packet", [10, 12, 12, 15, 15, 15]],
    ["Toor Dal", "", "", "kg", 25],
  ],
  [
    ["Parle-G", "65 g", "", "carton", 1],
    ["Amul Butter", "100 g", "", "piece", [10, 10, 10, 10, 12, 12]],
    ["Aashirvaad Atta", "5 kg", "Whole Wheat", "packet", 5],
    ["Thums Up", "2 litre", "", "carton", summer(3)],
    ["Frooti", "150 ml", "", "carton", summer(3)],
    ["Milkmaid", "400 g", "", "piece", [0, 0, 0, 0, 0, 12]],
  ],
  [
    ["Sugar", "", "", "kg", [30, 30, 30, 30, 35, 35]],
    ["Fortune Oil", "1 litre", "Soyabean", "piece", 10],
    ["Kurkure", "40 g", "Masala Munch", "carton", 1],
    ["Bournvita", "500 g", "", "piece", 6],
    ["Amul Ice Cream Cup", "100 ml", "Vanilla", "carton", summer(3)],
    ["Amul Chocobar", "60 ml", "", "carton", summer(2)],
  ],
];
const MILK_DAY = [
  ["Amul Taaza Milk", "500 ml", "Toned", "packet", [40, 40, 40, 42, 45, 45]],
  ["Amul Masti Dahi", "400 g", "", "piece", 12],
  ["Britannia Bread", "400 g", "White", "packet", 10],
];
const GUPTA_WEEKS = [
  [
    ["Surf Excel Easy Wash", "1 kg", "Detergent Powder", "piece", 12],
    ["Colgate Strong Teeth", "100 g", "", "piece", [12, 12, 12, 12, 15, 15]],
    ["Lux Soap", "100 g", "Rose", "dozen", 3],
    ["Vim Dishwash Bar", "145 g", "", "piece", 24],
    ["Harpic Toilet Cleaner", "500 ml", "", "piece", 6],
    ["Dettol Soap", "125 g", "Original", "piece", 12],
  ],
  [
    ["Surf Excel Easy Wash", "1 kg", "Detergent Powder", "piece", 10],
    ["Lifebuoy Soap", "100 g", "Total", "piece", 24],
    ["Parachute Coconut Oil", "100 ml", "", "piece", 12],
    ["Good Knight Refill", "45 ml", "", "piece", 12],
    ["Cadbury Dairy Milk", "13 g", "", "box", 2],
    ["Whisper Choice", "7 pads", "", "packet", 10],
    ["Pepsi", "750 ml", "", "carton", summer(2)],
  ],
];

function quantityIn(amount, back, month) {
  if (typeof amount === "number") return amount;
  if (Array.isArray(amount)) return amount[6 - back];
  return Math.max(1, Math.round(amount.base * SUMMER[Number(month.slice(5, 7)) - 1]));
}

/** The days of a month that fall on a weekday (0 is Sunday). */
function daysOn(month, weekday) {
  const days = [];
  for (let on = month; on.slice(0, 7) === month.slice(0, 7); on = addDays(on, 1)) {
    if (weekdayOf(on) === weekday) days.push(on);
  }
  return days;
}

const ORDERS = [];
for (let back = 6; back >= 1; back--) {
  const month = monthOf(day, -back);
  const order = (distributor, name, sentOn, lines) => {
    const wanted = lines
      .map(([item, pack, variant, unit, amount]) => ({ item, pack, variant, unit, quantity: quantityIn(amount, back, month) }))
      .filter((line) => line.quantity > 0);
    ORDERS.push({ id: idFor(`order:${month}:${name}`), distributor, sentOn, lines: wanted, back });
  };
  daysOn(month, 1).slice(0, 4).forEach((on, week) => order("sharma", `sharma-${week}`, on, SHARMA_WEEKS[week]));
  daysOn(month, 4).slice(0, 4).forEach((on, week) => order("sharma", `milk-${week}`, on, MILK_DAY));
  daysOn(month, 6).filter((_, week) => week === 1 || week === 3).forEach((on, half) => order("gupta", `gupta-${half}`, on, GUPTA_WEEKS[half]));
}
ORDERS.sort((a, b) => (a.sentOn < b.sentOn ? -1 : 1));

// Still open, made once: what there is to try on the first day.
const OPEN = [
  {
    id: idFor("order:open:today"),
    distributor: "sharma",
    sentOn: addDays(day, -1),
    open: "dispatched",
    lines: [
      { item: "Amul Taaza Milk", pack: "500 ml", variant: "Toned", unit: "packet", quantity: 45 },
      { item: "Britannia Bread", pack: "400 g", variant: "White", unit: "packet", quantity: 10 },
    ],
  },
  {
    id: idFor("order:open:check"),
    distributor: "gupta",
    sentOn: addDays(day, -2),
    open: "delivered",
    lines: [
      { item: "Vim Dishwash Bar", pack: "145 g", variant: "", unit: "piece", quantity: 30 },
      { item: "Colgate Strong Teeth", pack: "100 g", variant: "", unit: "piece", quantity: 12 },
    ],
  },
];

// The six orders earlier versions of this file made.
const old = [101, 102, 103, 104, 105, 106].map((n) => `00000000-0000-4000-8000-000000000${n}`);
const unused = await db.from("orders").delete().in("id", old);
if (unused.error) console.warn(`The old demo orders were kept: ${unused.error.message}`);

const existing = await db.from("orders").select("id").eq("shop_id", SHOP_ID).limit(5000);
if (existing.error) fail("order lookup", existing.error);
const have = new Set(existing.data.map((row) => row.id));

const previous = new Map(); // distributor -> product code -> selling units last time
const orders = [];
const lines = [];
for (const order of [...ORDERS, ...OPEN]) {
  const before = previous.get(order.distributor) ?? new Map();
  const current = new Map(before);
  let total = 0;
  const rows = order.lines.map((line, index) => {
    const { row, stock, rate } = findItem(order.distributor, line.item, line.pack, line.variant);
    const per = unitsPer(line.unit, row);
    const units = line.quantity * per;
    total += units * rate;
    const last = before.get(row.code);
    current.set(row.code, units);
    const arrived = !order.open;
    return {
      order_id: order.id,
      line_index: index,
      catalogue_item_id: catalogueIdForCode(stock.code),
      distributor_id: stock.id,
      raw_phrase: `${line.item} ${line.pack} ${line.quantity} ${line.unit}`.replace(/\s+/g, " "),
      brand: row.brand,
      item: line.item,
      variant: line.variant || null,
      pack_size: line.pack || null,
      quantity: line.quantity,
      unit: line.unit,
      confidence: 1,
      needs_clarification: false,
      resolved_by: "auto",
      delta_vs_last: last === undefined ? "new" : units === last ? "same" : units > last ? "more" : "less",
      unit_price: rate,
      units_per: per,
      accepted_quantity: line.quantity,
      received_quantity: arrived ? line.quantity : null,
    };
  });
  previous.set(order.distributor, current);
  order.total = money(total);
  if (have.has(order.id)) continue;
  lines.push(...rows);
  const expected = order.open === "dispatched" ? day : addDays(order.sentOn, 1);
  const delivered = order.open === "dispatched" ? null : at(expected, 15);
  orders.push({
    id: order.id,
    shop_id: SHOP_ID,
    distributor_id: DISTRIBUTORS[order.distributor].id,
    status: order.open ?? "delivered",
    created_at: at(order.sentOn, 9.5),
    sent_at: at(order.sentOn, 9.6),
    accepted_at: at(order.sentOn, 10),
    dispatched_at: at(expected, 0.2),
    delivered_at: delivered,
    confirmed_at: order.open ? null : at(expected, 15.2),
    updated_at: delivered ?? at(order.sentOn, 10),
    expected_date: expected,
    first_expected_date: expected,
    estimated_total: order.total,
    accepted_total: order.total,
    payable_total: order.open ? null : order.total,
  });
}
// A delivery can be in the future only when this runs early in the day.
for (const order of orders) {
  for (const field of ["dispatched_at", "delivered_at", "updated_at"]) {
    if (order[field] && Date.parse(order[field]) > NOW) order[field] = new Date(NOW - 60_000).toISOString();
  }
}
for (let i = 0; i < orders.length; i += 200) {
  const saved = await db.from("orders").insert(orders.slice(i, i + 200));
  if (saved.error) fail("order insert", saved.error);
}
for (let i = 0; i < lines.length; i += 500) {
  const saved = await db.from("order_lines").insert(lines.slice(i, i + 500));
  if (saved.error) fail("order line insert", saved.error);
}

// Paid, except the newest: those are part paid, or not yet.
const paidBefore = await db.from("payments").select("id").eq("shop_id", SHOP_ID).limit(1);
if (paidBefore.error) fail("payment lookup", paidBefore.error);
let payments = [];
if (paidBefore.data.length === 0) {
  for (const distributor of Object.keys(DISTRIBUTORS)) {
    const own = ORDERS.filter((order) => order.distributor === distributor);
    payments.push(
      ...own.slice(0, -1).map((order, index) => {
        const newest = index === own.length - 2;
        return {
          shop_id: SHOP_ID,
          distributor_id: DISTRIBUTORS[distributor].id,
          order_id: order.id,
          kind: "payment",
          // The newest but one is part paid: about two thirds, in whole hundreds.
          amount: newest ? Math.max(100, Math.round((order.total * 0.66) / 100) * 100) : order.total,
          method: index % 3 === 0 ? "online" : "cash",
          paid_on: addDays(order.sentOn, 3),
          recorded_by: "shop",
          status: "confirmed",
          created_at: at(addDays(order.sentOn, 3), 18),
          answered_at: at(addDays(order.sentOn, 3), 20),
        };
      }),
    );
  }
  const saved = await db.from("payments").insert(payments);
  if (saved.error) fail("payment insert", saved.error);
}
console.log(`Past orders up to ${THIS_MONTH}: ${orders.length} added, ${payments.length} payments added.`);
