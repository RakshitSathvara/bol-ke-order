/**
 * Three past, delivered orders for the demo shop, so both sites' order
 * screens, "नया / ज़्यादा / कम" and "वही जो पिछली बार" have something to work
 * with. Made-up demo data.
 * Safe to run again: the three orders are replaced, nothing else is touched.
 * Needs the catalogue loaded first (npm run seed:catalogue).
 *
 *   npm run seed:orders
 */
import { catalogueIdForCode } from "../domain/catalogueId.mjs";
import { SHOP_ID, database, fail, readCatalogue } from "./lib.mjs";

const catalogue = readCatalogue();
const find = (name, pack = "", variant = "") => {
  const row = catalogue.find(
    (item) => item.name === name && item.pack_size === pack && item.variant === variant,
  );
  if (!row) throw new Error(`Not in domain/catalogue.csv: ${name} ${variant} ${pack}`);
  return row;
};

// [name, pack, variant, quantity, unit]
const ORDERS = [
  {
    id: "00000000-0000-4000-8000-000000000101",
    daysAgo: 21,
    lines: [
      ["Parle-G", "65 g", "", 2, "carton"],
      ["Maggi 2-Minute Noodles", "70 g", "Masala", 2, "carton"],
      ["Tata Salt", "1 kg", "", 20, "packet"],
      ["Surf Excel Easy Wash", "1 kg", "Detergent Powder", 12, "piece"],
      ["Amul Butter", "100 g", "", 10, "piece"],
      ["Red Label Tea", "250 g", "", 10, "packet"],
      ["Colgate Strong Teeth", "100 g", "", 12, "piece"],
      ["Sugar", "", "", 50, "kg"],
      ["Fortune Oil", "1 litre", "Soyabean", 12, "piece"],
      ["Lux Soap", "100 g", "Rose", 3, "dozen"],
    ],
  },
  {
    id: "00000000-0000-4000-8000-000000000102",
    daysAgo: 14,
    lines: [
      ["Parle-G", "65 g", "", 3, "carton"],
      ["Maggi 2-Minute Noodles", "70 g", "Masala", 2, "carton"],
      ["Aashirvaad Atta", "5 kg", "Whole Wheat", 4, "packet"],
      ["Amul Butter", "100 g", "", 12, "piece"],
      ["Thums Up", "2 litre", "", 1, "carton"],
      ["Vim Dishwash Bar", "145 g", "", 24, "piece"],
      ["Sugar", "", "", 50, "kg"],
      ["Kurkure", "40 g", "Masala Munch", 1, "carton"],
      ["Dettol Soap", "75 g", "Original", 12, "piece"],
    ],
  },
  {
    id: "00000000-0000-4000-8000-000000000103",
    daysAgo: 7,
    lines: [
      ["Parle-G", "65 g", "", 2, "carton"],
      ["Maggi 2-Minute Noodles", "70 g", "Masala", 3, "carton"],
      ["Tata Salt", "1 kg", "", 20, "packet"],
      ["Surf Excel Easy Wash", "1 kg", "Detergent Powder", 12, "piece"],
      ["Amul Butter", "100 g", "", 10, "piece"],
      ["Red Label Tea", "250 g", "", 12, "packet"],
      ["Sugar", "", "", 40, "kg"],
      ["Britannia Good Day", "75 g", "Butter", 2, "carton"],
      ["Clinic Plus Shampoo", "6 ml", "", 2, "box"],
      ["Fortune Oil", "1 litre", "Soyabean", 10, "piece"],
      ["Haldiram's Bhujia Sev", "200 g", "", 15, "packet"],
      ["Bournvita", "500 g", "", 6, "piece"],
    ],
  },
];

const perUnit = (unit, caseSize) => (unit === "carton" ? caseSize || 1 : unit === "dozen" ? 12 : 1);

const db = database();
let previous = new Map(); // catalogue id -> selling units on the order before

for (const order of ORDERS) {
  const createdAt = new Date(Date.now() - order.daysAgo * 86_400_000);
  createdAt.setHours(21, 45, 0, 0); // closing time
  const sentAt = new Date(createdAt.getTime() + 3 * 60_000);

  let total = 0;
  const current = new Map();
  const lines = order.lines.map(([name, pack, variant, quantity, unit], index) => {
    const item = find(name, pack, variant);
    const id = catalogueIdForCode(item.code);
    const units = quantity * perUnit(unit, Number(item.case_size));
    total += units * Number(item.mrp);
    current.set(id, units);
    const before = previous.get(id);
    return {
      order_id: order.id,
      line_index: index,
      catalogue_item_id: id,
      raw_phrase: `${name} ${pack} ${quantity} ${unit}`.replace(/\s+/g, " "),
      brand: item.brand,
      item: name,
      variant: variant || null,
      pack_size: pack || null,
      quantity,
      unit,
      confidence: 1,
      needs_clarification: false,
      resolved_by: "auto",
      delta_vs_last:
        before === undefined ? "new" : units === before ? "same" : units > before ? "more" : "less",
    };
  });
  previous = current;

  const saved = await db.from("orders").upsert(
    {
      id: order.id,
      shop_id: SHOP_ID,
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

  console.log(`${createdAt.toDateString()}: ${lines.length} lines, about ₹${Math.round(total)}`);
}
