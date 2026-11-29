/**
 * Creates (or resets) the two demo logins: one for the demo shop on the store
 * site, one for the demo distributor on the distributor site.
 *
 * Login ids and passwords are read from the environment, then from .env.local
 * (SEED_STORE_LOGIN, SEED_STORE_PASSWORD, SEED_DISTRIBUTOR_LOGIN,
 * SEED_DISTRIBUTOR_PASSWORD). A missing password is generated and written into
 * .env.local; it is never printed. Running this again resets both passwords to
 * what those settings say. The Docker setup passes its own demo logins.
 *
 *   npm run seed:accounts
 */
import fs from "node:fs";
import { randomInt } from "node:crypto";
import { hashPassword } from "../lib/auth/password.mjs";
import { DISTRIBUTOR_ID, SHOP_ID, database, fail } from "./lib.mjs";

const ENV_FILE = ".env.local";
const WORDS = ["kirana", "dukaan", "carton", "bazaar", "mandi", "thela", "galla", "tarazu", "bori", "peti"];

function readOptional(name) {
  if (process.env[name]?.trim()) return process.env[name].trim();
  if (!fs.existsSync(ENV_FILE)) return null;
  const match = fs.readFileSync(ENV_FILE, "utf8").match(new RegExp(`^${name}=(.*)$`, "m"));
  return match?.[1].trim() || null;
}

/** Sets NAME=value in .env.local, replacing an empty line for it if there is one. */
function writeEnv(name, value) {
  const text = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, "utf8") : "";
  const line = new RegExp(`^${name}=.*$`, "m");
  fs.writeFileSync(
    ENV_FILE,
    line.test(text) ? text.replace(line, `${name}=${value}`) : `${text.replace(/\n*$/, "\n")}${name}=${value}\n`,
  );
}

function setting(name, fallback) {
  const existing = readOptional(name);
  if (existing) return existing;
  const value = fallback();
  writeEnv(name, value);
  return value;
}

const passphrase = () =>
  `${WORDS[randomInt(WORDS.length)]}-${WORDS[randomInt(WORDS.length)]}-${randomInt(1000, 10000)}`;

const db = database();

const shop = await db.from("shops").select("name").eq("id", SHOP_ID).maybeSingle();
const distributor = await db.from("distributors").select("name").eq("id", DISTRIBUTOR_ID).maybeSingle();
if (shop.error || !shop.data) fail("demo shop lookup", shop.error ?? new Error("run supabase/seed.sql first"));
if (distributor.error || !distributor.data) fail("demo distributor lookup", distributor.error ?? new Error("run supabase/seed.sql first"));

const accounts = [
  {
    role: "store",
    login_id: setting("SEED_STORE_LOGIN", () => "ramesh").toLowerCase(),
    password: setting("SEED_STORE_PASSWORD", passphrase),
    display_name: shop.data.name,
    shop_id: SHOP_ID,
    distributor_id: DISTRIBUTOR_ID,
  },
  {
    role: "distributor",
    login_id: setting("SEED_DISTRIBUTOR_LOGIN", () => "distributor").toLowerCase(),
    password: setting("SEED_DISTRIBUTOR_PASSWORD", passphrase),
    display_name: distributor.data.name,
    shop_id: null,
    distributor_id: DISTRIBUTOR_ID,
  },
];

for (const { password, ...account } of accounts) {
  if (password.length < 8) fail(`${account.role} password`, new Error("must be at least 8 characters"));
  const saved = await db.from("accounts").upsert(
    { ...account, password_hash: hashPassword(password), failed_attempts: 0, locked_until: null },
    { onConflict: "login_id" },
  );
  if (saved.error) fail(`${account.role} account`, saved.error);
  const where = process.env[account.role === "store" ? "SEED_STORE_PASSWORD" : "SEED_DISTRIBUTOR_PASSWORD"]
    ? "the environment"
    : ENV_FILE;
  console.log(`${account.role} site: login id "${account.login_id}" (password is in ${where})`);
}
