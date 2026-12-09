/**
 * Loads domain/catalogue.csv into the database named in .env.local (or the
 * environment). Its "distributors" column says who stocks each product:
 * Sharma Traders, Gupta Agency or both. Each distributor gets a row of its own
 * with its own code (lib.mjs), and the rows for one product share its
 * product_key, the code in the file.
 *
 * Safe to run again: rows are upserted by id, and the names that came with the
 * catalogue are replaced. Each shop's own words are kept. Rates, carton
 * and box sizes edited on the distributor site are overwritten by the file. A row the
 * file no longer lists is deleted, unless an order still points at it; then it
 * is kept and reported.
 *
 *   npm run seed:catalogue
 *   npm run seed:catalogue -- --forget-learned   also deletes every shop's own
 *       words (added by hand or learned from answers)
 */
import { catalogueIdForCode } from "../domain/catalogueId.mjs";
import { DISTRIBUTORS, database, fail, readCatalogue, stockedBy } from "./lib.mjs";

const rows = readCatalogue();
const blank = (value) => (value === "" ? null : value);
const numberOr = (value) => (value === "" ? null : Number(value));

// One entry per distributor that stocks a product.
const entries = rows.flatMap((row) => stockedBy(row).map((stock) => ({ row, stock })));

const items = entries.map(({ row, stock }) => ({
  id: catalogueIdForCode(stock.code),
  distributor_id: stock.id,
  distributor_item_code: stock.code,
  product_key: row.code,
  brand: blank(row.brand),
  name: row.name,
  variant: blank(row.variant),
  pack_size: blank(row.pack_size),
  unit: row.unit,
  // "mrp" is the agency's rate. Gupta Agency's is its own where the file gives one.
  mrp: numberOr((stock.name === "gupta" && row.gupta_mrp) || row.mrp),
  case_size: numberOr(row.case_size),
  box_size: numberOr(row.box_size),
}));

const aliases = entries.flatMap(({ row, stock }) =>
  [...new Set(row.aliases.split("|").map((alias) => alias.trim().toLowerCase()).filter(Boolean))].map(
    (alias) => ({ catalogue_item_id: catalogueIdForCode(stock.code), alias, source: "seed" }),
  ),
);

const db = database();

const upserted = await db.from("catalogue_items").upsert(items, { onConflict: "id" });
if (upserted.error) fail("catalogue_items upsert", upserted.error);

const ids = items.map((item) => item.id);

// Names that came with the catalogue have no shop; replace them wholesale.
// A shop's own words (shop_id set) are never touched here.
const cleared = await db
  .from("catalogue_aliases")
  .delete()
  .is("shop_id", null)
  .in("catalogue_item_id", ids);
if (cleared.error) fail("seed alias cleanup", cleared.error);

for (let i = 0; i < aliases.length; i += 500) {
  const inserted = await db.from("catalogue_aliases").insert(aliases.slice(i, i + 500));
  if (inserted.error) fail("catalogue_aliases insert", inserted.error);
}

if (process.argv.includes("--forget-learned")) {
  const forgotten = await db
    .from("catalogue_aliases")
    .delete()
    .not("shop_id", "is", null)
    .in("catalogue_item_id", ids)
    .select("alias");
  if (forgotten.error) fail("shop word cleanup", forgotten.error);
  console.log(`Forgot ${forgotten.data.length} of the shops' own words.`);
}

// Rows these distributors had that the file no longer lists.
const listed = new Set(ids);
const existing = await db
  .from("catalogue_items")
  .select("id, distributor_item_code")
  .in("distributor_id", Object.values(DISTRIBUTORS).map((distributor) => distributor.id));
if (existing.error) fail("catalogue lookup", existing.error);
const stale = existing.data.filter((row) => !listed.has(row.id));

let removed = 0;
const kept = [];
for (let i = 0; i < stale.length; i += 100) {
  const batch = stale.slice(i, i + 100);
  const used = await db
    .from("order_lines")
    .select("catalogue_item_id")
    .in("catalogue_item_id", batch.map((row) => row.id));
  if (used.error) fail("order line lookup", used.error);
  const onOrders = new Set(used.data.map((row) => row.catalogue_item_id));
  for (const row of batch) {
    if (onOrders.has(row.id)) {
      // Still on an order: keep it, grouped with the product it is.
      const code = row.distributor_item_code ?? "";
      const keptRow = await db
        .from("catalogue_items")
        .update({ product_key: code.replace(/^GUP-/, "BKO-") || null })
        .eq("id", row.id);
      if (keptRow.error) fail("stale row update", keptRow.error);
      kept.push(code || row.id);
      continue;
    }
    const aliasesGone = await db.from("catalogue_aliases").delete().eq("catalogue_item_id", row.id);
    if (aliasesGone.error) fail("stale alias cleanup", aliasesGone.error);
    const gone = await db.from("catalogue_items").delete().eq("id", row.id);
    if (gone.error) fail("stale row delete", gone.error);
    removed += 1;
  }
}

const per = Object.entries(DISTRIBUTORS)
  .map(([name, distributor]) => `${name} ${items.filter((item) => item.distributor_id === distributor.id).length}`)
  .join(", ");
console.log(`Loaded ${items.length} rows for ${rows.length} products (${per}) and ${aliases.length} aliases.`);
if (removed > 0) console.log(`Removed ${removed} rows the file no longer lists.`);
if (kept.length > 0) console.log(`Kept ${kept.length} unlisted rows that orders still use: ${kept.join(", ")}`);
