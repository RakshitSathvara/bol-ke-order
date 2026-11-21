/**
 * One-time setup for hosting on Vercel. Run it yourself: `npm run vercel:setup`.
 *
 *   1. Signs you in to Vercel (opens the browser) if you are not signed in.
 *   2. Creates the Vercel project and links this folder to it.
 *   3. Copies the settings the app needs from .env.local to the project's
 *      Production environment.
 *
 * Step 3 is the one that sends your keys off this machine, which is why a
 * person runs this and not an assistant. Values are never printed. Run it
 * again after a key changes; SESSION_SECRET is made once and then left alone,
 * so a second run does not sign everyone out.
 *
 * `npm run vercel:setup -- --check` only reports what would be sent.
 * `npm run vercel:setup -- --deploy` also deploys to production at the end.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";

const PROJECT = process.env.VERCEL_PROJECT ?? "bol-ke-order";
const CLI = ["--yes", "vercel@66"];
const CHECK_ONLY = process.argv.includes("--check");
const DEPLOY = process.argv.includes("--deploy");
const STEPS = DEPLOY ? 4 : 3;

// Copied from .env.local. `secret: true` is stored so it cannot be read back.
const FROM_LOCAL = [
  { name: "SARVAM_API_KEY", secret: true, required: true },
  { name: "SUPABASE_URL", secret: false, required: true },
  { name: "SUPABASE_SECRET_KEY", secret: true, required: true },
  { name: "ANTHROPIC_API_KEY", secret: true, required: false },
  { name: "ANTHROPIC_WORKSPACE_ID", secret: false, required: false },
  { name: "WHATSAPP_TOKEN", secret: true, required: false },
  { name: "WHATSAPP_PHONE_NUMBER_ID", secret: false, required: false },
];
// Not copied on purpose: SEED_* (demo passwords, only the seed scripts read
// them) and SESSION_SECRET (production gets its own, made below).

function vercel(args, { input, show = false } = {}) {
  const result = spawnSync("npx", [...CLI, ...args], {
    input,
    encoding: "utf8",
    stdio: show ? "inherit" : ["pipe", "pipe", "pipe"],
  });
  return {
    ok: result.status === 0,
    // What the command answered, without the tool's own banner and progress lines.
    out: (result.stdout ?? "").trim(),
    text: `${result.stdout ?? ""}${result.stderr ?? ""}`,
  };
}

function stop(message) {
  console.error(`\n✗ ${message}`);
  process.exit(1);
}

/** A value from .env.local, without surrounding quotes; null when absent or empty. */
function localValue(file, name) {
  const match = file.match(new RegExp(`^${name}=(.*)$`, "m"));
  if (!match) return null;
  const value = match[1].trim().replace(/^(["'])(.*)\1$/, "$2");
  return value === "" ? null : value;
}

if (!fs.existsSync(".env.local")) stop("No .env.local here. Run this from the project folder.");
const file = fs.readFileSync(".env.local", "utf8");
const settings = FROM_LOCAL.map((setting) => ({ ...setting, value: localValue(file, setting.name) }));

const missing = settings.filter((setting) => setting.required && !setting.value);
if (missing.length > 0) {
  stop(`.env.local has no value for: ${missing.map((setting) => setting.name).join(", ")}`);
}
const toSend = settings.filter((setting) => setting.value);

if (CHECK_ONLY) {
  console.log(`Project: ${PROJECT}`);
  console.log(`Would copy to Vercel (Production): ${toSend.map((setting) => setting.name).join(", ")}`);
  console.log("Would create on Vercel if absent: SESSION_SECRET");
  const skipped = settings.filter((setting) => !setting.value).map((setting) => setting.name);
  if (skipped.length > 0) console.log(`Not set locally, skipped: ${skipped.join(", ")}`);
  process.exit(0);
}

// 1. Sign in
console.log(`1/${STEPS}  Vercel sign-in`);
if (!vercel(["whoami"]).ok) {
  vercel(["login"], { show: true });
  if (!vercel(["whoami"]).ok) stop("Not signed in to Vercel. Run this again when you are ready.");
}
console.log(`     signed in as ${vercel(["whoami"]).out.split("\n").pop()}`);

// 2. Project
console.log(`\n2/${STEPS}  Project “${PROJECT}”`);
if (fs.existsSync(".vercel/project.json")) {
  console.log("     this folder is already linked");
} else {
  const created = vercel(["project", "create", PROJECT]);
  if (!created.ok && !/already exists/i.test(created.text)) {
    stop(`Could not create the project:\n${created.text.trim()}`);
  }
  vercel(["link", "--yes", "--project", PROJECT], { show: true });
  if (!fs.existsSync(".vercel/project.json")) stop("Could not link this folder to the project.");
}

// 3. Settings
console.log(`\n3/${STEPS}  Settings → Production`);
for (const setting of toSend) {
  const added = vercel(
    [
      "env", "add", setting.name,
      "--environment", "production",
      setting.secret ? "--sensitive" : "--no-sensitive",
      "--force", "--yes",
    ],
    { input: setting.value },
  );
  if (!added.ok) stop(`Could not set ${setting.name}:\n${added.text.trim()}`);
  console.log(`     ✓ ${setting.name}`);
}

// Production signs its sessions with its own secret, never the laptop's.
const listed = vercel(["env", "list", "--environment", "production"]);
if (!listed.ok) stop(`Could not list the project's settings:\n${listed.text.trim()}`);
if (/\bSESSION_SECRET\b/.test(listed.text)) {
  console.log("     ✓ SESSION_SECRET (already there, left alone)");
} else {
  const added = vercel(
    ["env", "add", "SESSION_SECRET", "--environment", "production", "--sensitive", "--yes"],
    { input: randomBytes(48).toString("base64url") },
  );
  if (!added.ok) stop(`Could not set SESSION_SECRET:\n${added.text.trim()}`);
  console.log("     ✓ SESSION_SECRET (new, made for production)");
}

if (!DEPLOY) {
  console.log("\nDone. Deploy with:  npx vercel@66 deploy --prod");
  process.exit(0);
}

// 4. Deploy
console.log(`\n4/${STEPS}  Deploy to production (a minute or two)`);
if (!vercel(["deploy", "--prod", "--yes"], { show: true }).ok) {
  stop("The deploy did not finish. The lines above say why.");
}
console.log("\nDone. The site is live at the Production address above.");
