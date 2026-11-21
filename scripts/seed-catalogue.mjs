/**
 * Loads domain/catalogue.csv into the Supabase project named in .env.local.
 * Safe to run again: rows are upserted by id, and the names that came with the
 * catalogue are replaced. Each shop's own words are kept. Note that prices and
 * carton sizes edited on the distributor site are overwritten by the file.
 *
 *   npm run seed:catalogue
 *   npm run seed:catalogue -- --forget-learned   also deletes every shop's own
 *       words (added by hand or learned from answers)
 */
import { catalogueIdForCode } from "../domain/catalogueId.mjs";
import { DISTRIBUTOR_ID, database, fail, readCatalogue } from "./lib.mjs";

const rows = readCatalogue();
const blank = (value) => (value === "" ? null : value);

const items = rows.map((row) => ({
  id: catalogueIdForCode(row.code),
  distributor_id: DISTRIBUTOR_ID,
  distributor_item_code: row.code,
  brand: blank(row.brand),
  name: row.name,
  variant: blank(row.variant),
  pack_size: blank(row.pack_size),
  unit: row.unit,
  mrp: row.mrp === "" ? null : Number(row.mrp),
  case_size: row.case_size === "" ? null : Number(row.case_size),
}));

const aliases = rows.flatMap((row) =>
  [...new Set(row.aliases.split("|").map((alias) => alias.trim().toLowerCase()).filter(Boolean))].map(
    (alias) => ({ catalogue_item_id: catalogueIdForCode(row.code), alias, source: "seed" }),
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

console.log(`Loaded ${items.length} items and ${aliases.length} aliases.`);
