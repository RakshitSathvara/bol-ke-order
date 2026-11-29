/** Shared by the seed scripts: env from .env.local, a CSV reader, a Supabase client. */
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

export function database() {
  return createClient(readEnv("SUPABASE_URL"), readEnv("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false },
  });
}

export function fail(step, error) {
  console.error(`${step} failed: ${error.message}`);
  process.exit(1);
}
