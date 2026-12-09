/** Shared by the seed scripts: env from .env.local, a CSV reader, dates, a Supabase client. */
import { createHash } from "node:crypto";
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

export const DISTRIBUTOR_ID = "00000000-0000-4000-8000-000000000001"; // Sharma Traders; domain/demo.ts
export const SECOND_DISTRIBUTOR_ID = "00000000-0000-4000-8000-000000000004"; // Gupta Agency
export const SHOP_ID = "00000000-0000-4000-8000-000000000002";

/**
 * The names used in domain/catalogue.csv's "distributors" column. Each
 * distributor's rows get its own item code: Sharma Traders keeps the file's
 * BKO- code, Gupta Agency the same number as GUP-.
 */
export const DISTRIBUTORS = {
  sharma: { id: DISTRIBUTOR_ID, codePrefix: "BKO-" },
  gupta: { id: SECOND_DISTRIBUTOR_ID, codePrefix: "GUP-" },
};

/** Who stocks one product of the CSV, with each distributor's own code. */
export function stockedBy(row) {
  return row.distributors
    .split("|")
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => {
      const distributor = DISTRIBUTORS[name];
      if (!distributor) throw new Error(`Unknown distributor "${name}" for ${row.code}`);
      return { name, id: distributor.id, code: row.code.replace(/^BKO-/, distributor.codePrefix) };
    });
}

export function readEnv(name) {
  if (process.env[name]) return process.env[name];
  // In Docker there is no .env.local: everything comes from the environment.
  const file = fs.existsSync(".env.local") ? fs.readFileSync(".env.local", "utf8") : "";
  const match = file.match(new RegExp(`^${name}=(.+)$`, "m"));
  if (!match) throw new Error(`${name} is not set in the environment or in .env.local`);
  return match[1].trim();
}

/** Minimal CSV reader: commas, double-quoted fields, "" for a quote. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(field); field = ""; }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
    } else field += char;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows;
  return body.map((values) => Object.fromEntries(header.map((key, i) => [key, values[i] ?? ""])));
}

export function readCatalogue() {
  return parseCsv(fs.readFileSync("domain/catalogue.csv", "utf8"));
}

let catalogue = null;

/** One agency's row for a product, found by name, pack and variant, with its rate. */
export function findItem(distributor, name, pack = "", variant = "") {
  catalogue ??= readCatalogue();
  const row = catalogue.find((item) => item.name === name && item.pack_size === pack && item.variant === variant);
  if (!row) throw new Error(`Not in domain/catalogue.csv: ${name} ${variant} ${pack}`);
  const stock = stockedBy(row).find((entry) => entry.name === distributor);
  if (!stock) throw new Error(`${distributor} does not stock ${name} ${variant} ${pack}`);
  return { row, stock, rate: Number((distributor === "gupta" && row.gupta_mrp) || row.mrp) };
}

/** Selling units in one carton, box, dozen or single. */
export function unitsPer(unit, row) {
  if (unit === row.unit) return 1;
  if (unit === "carton") return Number(row.case_size) || 1;
  if (unit === "box") return Number(row.box_size) || 1;
  return unit === "dozen" ? 12 : 1;
}

export const money = (value) => Math.round(value * 100) / 100;

/** The same name always gives the same id, so running a script again finds its own rows. */
export function idFor(name) {
  const hex = createHash("md5").update(`bko-demo:${name}`).digest("hex");
  return [hex.slice(0, 8), hex.slice(8, 12), `4${hex.slice(13, 16)}`, `8${hex.slice(17, 20)}`, hex.slice(20, 32)].join("-");
}

// Days are yyyy-mm-dd in India, as in lib/dates.ts.
const OFFSET_MS = 5.5 * 3_600_000;
export const today = () => new Date(Date.now() + OFFSET_MS).toISOString().slice(0, 10);
export const addDays = (day, days) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
export const weekdayOf = (day) => new Date(`${day}T00:00:00Z`).getUTCDay();
/** A time on a day in India, hours as a number: 9.5 is half past nine. */
export const at = (day, hours) => new Date(Date.parse(`${day}T00:00:00Z`) - OFFSET_MS + hours * 3_600_000).toISOString();
export function monthOf(day, move = 0) {
  const date = new Date(`${day.slice(0, 7)}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + move);
  return date.toISOString().slice(0, 10);
}

export function database() {
  return createClient(readEnv("SUPABASE_URL"), readEnv("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false },
  });
}

export function fail(step, error) {
  console.error(`${step} failed: ${error.message}`);
  process.exit(1);
}
