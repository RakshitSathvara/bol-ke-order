/**
 * Six past, delivered orders for the demo shop: three to Sharma Traders and
 * three to Gupta Agency, so each distributor's inbox, "नया / ज़्यादा / कम"
 * and "वही जो पिछली बार" have something to work with, and so a product both
 * distributors stock goes to whichever supplied it last. Made-up demo data.
 *
 * Some products both distributors stock are left out on purpose: Maggi, for
 * one, has never been ordered, so the app asks who should get it.
 *
 * Safe to run again: the six orders are replaced, nothing else is touched.
 * Needs the catalogue loaded first (npm run seed:catalogue).
 *
 *   npm run seed:orders
 */
import { catalogueIdForCode } from "../domain/catalogueId.mjs";
import { SHOP_ID, database, fail, readCatalogue, stockedBy } from "./lib.mjs";

const catalogue = readCatalogue();

/** One distributor's row for a product, found by name, pack and variant. */
const find = (distributor, name, pack = "", variant = "") => {
  const row = catalogue.find(
    (item) => item.name === name && item.pack_size === pack && item.variant === variant,
  );
  if (!row) throw new Error(`Not in domain/catalogue.csv: ${name} ${variant} ${pack}`);
  const stock = stockedBy(row).find((entry) => entry.name === distributor);
  if (!stock) throw new Error(`${distributor} does not stock ${name} ${variant} ${pack}`);
  return { row, stock };
};

// [name, pack, variant, quantity, unit]
const ORDERS = [
  {
    id: "00000000-0000-4000-8000-000000000101",
    distributor: "sharma",
    daysAgo: 21,
    lines: [
      ["Parle-G", "65 g", "", 2, "carton"],
      ["Tata Salt", "1 kg", "", 20, "packet"],
      ["Aashirvaad Atta", "5 kg", "Whole Wheat", 5, "packet"],
      ["Fortune Oil", "1 litre", "Soyabean", 12, "piece"],
      ["Sugar", "", "", 50, "kg"],
      ["Amul Butter", "100 g", "", 10, "piece"],
      ["Red Label Tea", "250 g", "", 10, "packet"],
      ["Britannia Good Day", "75 g", "Butter", 1, "carton"],
      ["Haldiram's Bhujia Sev", "200 g", "", 10, "packet"],
    ],
  },
  {
    id: "00000000-0000-4000-8000-000000000102",
    distributor: "gupta",
    daysAgo: 20,
    lines: [
      ["Surf Excel Easy Wash", "1 kg", "Detergent Powder", 12, "piece"],
      ["Colgate Strong Teeth", "100 g", "", 12, "piece"],
      ["Lux Soap", "100 g", "Rose", 3, "dozen"],
      ["Vim Dishwash Bar", "145 g", "", 24, "piece"],
      ["Harpic Toilet Cleaner", "500 ml", "", 6, "piece"],
      ["Dettol Soap", "125 g", "Original", 12, "piece"],
    ],
  },
  {
    id: "00000000-0000-4000-8000-000000000103",
    distributor: "sharma",
    daysAgo: 14,
    lines: [
      ["Parle-G", "65 g", "", 3, "carton"],
      ["Aashirvaad Atta", "5 kg", "Whole Wheat", 4, "packet"],
      ["Amul Butter", "100 g", "", 12, "piece"],
      ["Thums Up", "2 litre", "", 1, "carton"],
      ["Sugar", "", "", 50, "kg"],
      ["Kurkure", "40 g", "Masala Munch", 1, "carton"],
      ["Toor Dal", "", "", 25, "kg"],
      ["Frooti", "150 ml", "", 2, "carton"],
    ],
  },
  {
    id: "00000000-0000-4000-8000-000000000104",
    distributor: "gupta",
    daysAgo: 13,
    lines: [
      ["Surf Excel Easy Wash", "1 kg", "Detergent Powder", 12, "piece"],
      ["Surf Excel Matic", "1 kg", "Top Load", 6, "piece"],
      ["Lifebuoy Soap", "100 g", "Total", 24, "piece"],
      ["Parachute Coconut Oil", "100 ml", "", 12, "piece"],
      ["Good Knight Refill", "45 ml", "", 12, "piece"],
      ["Cadbury Dairy Milk", "13 g", "", 2, "box"],
    ],
  },
  {
    id: "00000000-0000-4000-8000-000000000105",
    distributor: "sharma",
    daysAgo: 7,
    lines: [
      ["Parle-G", "65 g", "", 2, "carton"],
      ["Tata Salt", "1 kg", "", 20, "packet"],
      ["Amul Butter", "100 g", "", 10, "piece"],
      ["Red Label Tea", "250 g", "", 12, "packet"],
      ["Sugar", "", "", 40, "kg"],
      ["Britannia Good Day", "75 g", "Butter", 2, "carton"],
      ["Fortune Oil", "1 litre", "Soyabean", 10, "piece"],
      ["Haldiram's Bhujia Sev", "200 g", "", 15, "packet"],
      ["Bournvita", "500 g", "", 6, "piece"],
      ["Britannia Marie Gold", "120 g", "", 1, "carton"],
    ],
  },
  {
    id: "00000000-0000-4000-8000-000000000106",
    distributor: "gupta",
    daysAgo: 6,
    lines: [
      ["Surf Excel Easy Wash", "1 kg", "Detergent Powder", 10, "piece"],
      ["Vim Dishwash Bar", "145 g", "", 24, "piece"],
      ["Colgate Strong Teeth", "100 g", "", 12, "piece"],
      ["Dettol Soap", "75 g", "Original", 12, "piece"],
      ["Whisper Choice", "7 pads", "", 10, "piece"],
      ["Pepsi", "750 ml", "", 1, "carton"],
    ],
  },
];

const perUnit = (unit, caseSize) => (unit === "carton" ? caseSize || 1 : unit === "dozen" ? 12 : 1);

const db = database();
// Per distributor: product key -> selling units on that distributor's order before.
const previous = new Map();

for (const order of ORDERS) {
  const createdAt = new Date(Date.now() - order.daysAgo * 86_400_000);
  createdAt.setHours(21, 45, 0, 0); // closing time
  const sentAt = new Date(createdAt.getTime() + 3 * 60_000);

  let total = 0;
  let distributorId = null;
  const before = previous.get(order.distributor) ?? new Map();
  const current = new Map();
  const lines = order.lines.map(([name, pack, variant, quantity, unit], index) => {
    const { row, stock } = find(order.distributor, name, pack, variant);
    distributorId = stock.id;
    const units = quantity * perUnit(unit, Number(row.case_size));
    total += units * Number(row.mrp);
    current.set(row.code, units);
    const last = before.get(row.code);
    return {
      order_id: order.id,
      line_index: index,
      catalogue_item_id: catalogueIdForCode(stock.code),
      distributor_id: stock.id,
      raw_phrase: `${name} ${pack} ${quantity} ${unit}`.replace(/\s+/g, " "),
      brand: row.brand,
      item: name,
      variant: variant || null,
      pack_size: pack || null,
      quantity,
      unit,
      confidence: 1,
      needs_clarification: false,
      resolved_by: "auto",
      delta_vs_last:
        last === undefined ? "new" : units === last ? "same" : units > last ? "more" : "less",
    };
  });
  previous.set(order.distributor, current);

  const saved = await db.from("orders").upsert(
    {
      id: order.id,
      shop_id: SHOP_ID,
      distributor_id: distributorId,
      status: "delivered",
      created_at: createdAt.toISOString(),
      sent_at: sentAt.toISOString(),
      updated_at: new Date(sentAt.getTime() + 18 * 3_600_000).toISOString(), // next afternoon
      distributor_note: null,
      estimated_total: Math.round(total * 100) / 100,
    },
    { onConflict: "id" },
  );
  if (saved.error) fail("order upsert", saved.error);

  const cleared = await db.from("order_lines").delete().eq("order_id", order.id);
  if (cleared.error) fail("order line cleanup", cleared.error);
  const inserted = await db.from("order_lines").insert(lines);
  if (inserted.error) fail("order line insert", inserted.error);

  console.log(
    `${createdAt.toDateString()}, ${order.distributor}: ${lines.length} lines, about ₹${Math.round(total)}`,
  );
}
