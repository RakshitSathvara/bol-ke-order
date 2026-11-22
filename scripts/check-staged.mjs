/**
 * Runs before every commit (.husky/pre-commit) and refuses one that would put
 * a secret into the repository. It looks only at what is staged, for:
 *
 *   1. an env file other than .env.example;
 *   2. a value in .env.example next to a name that holds a secret;
 *   3. a real value from this machine's .env.local, anywhere in an added line;
 *   4. a string shaped like a well-known kind of key.
 *
 * It never prints a value it finds. To commit anyway: `git commit --no-verify`.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

/** Names whose values are secrets. */
const SECRET_NAME = /(KEY|SECRET|TOKEN|PASSWORD|PASSCODE)/;

/** Shorter values are too likely to turn up by chance in ordinary text. */
const MIN_SECRET_LENGTH = 12;

/** Key formats that vendors publish, so they can be spotted without knowing the key. */
const KEY_SHAPES = [
  { what: "an Anthropic API key", pattern: /sk-ant-[A-Za-z0-9_-]{20,}/ },
  { what: "a Supabase secret key", pattern: /sb_secret_[A-Za-z0-9_-]{20,}/ },
  { what: "a signed token (JWT)", pattern: /eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/ },
  { what: "a GitHub token", pattern: /(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})/ },
  { what: "a Meta or WhatsApp access token", pattern: /EAA[A-Za-z0-9]{60,}/ },
  { what: "a private key", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

/** True for .env, .env.local, apps/web/.env.production and the like; false for .env.example. */
export function isEnvFile(path) {
  const name = path.split("/").pop() ?? "";
  return /^\.env(\..+)?$/.test(name) && name !== ".env.example";
}

/** `NAME=value` lines as { name, value }, with surrounding quotes removed. Comments count too. */
export function readAssignments(text) {
  const found = [];
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*#?\s*([A-Z][A-Z0-9_]*)=(.*)$/);
    if (!match) continue;
    const value = match[2].trim().replace(/^(["'])(.*)\1$/, "$2");
    found.push({ name: match[1], value });
  }
  return found;
}

/** Names in .env.example that hold a secret and have been given a value. */
export function filledSecrets(envExample) {
  return readAssignments(envExample)
    .filter(({ name, value }) => SECRET_NAME.test(name) && value !== "")
    .map(({ name }) => name);
}

/** The secrets in an env file that are long enough to search for. */
export function secretsIn(envFile) {
  return readAssignments(envFile).filter(
    ({ name, value }) => SECRET_NAME.test(name) && value.length >= MIN_SECRET_LENGTH,
  );
}

/** The lines a staged diff adds, as { file, line, text }. */
export function addedLines(diff) {
  const lines = [];
  let file = null;
  let lineNumber = 0;
  for (const row of diff.split("\n")) {
    if (row.startsWith("+++ ")) {
      file = row === "+++ /dev/null" ? null : row.slice(4).replace(/^b\//, "");
    } else if (row.startsWith("@@")) {
      const match = row.match(/\+(\d+)/);
      lineNumber = match ? Number(match[1]) : 0;
    } else if (row.startsWith("+") && file) {
      lines.push({ file, line: lineNumber, text: row.slice(1) });
      lineNumber++;
    } else if (!row.startsWith("-") && !row.startsWith("\\")) {
      lineNumber++; // a context line
    }
  }
  return lines;
}

/**
 * Secrets among added lines: the machine's own values first, then well-known
 * key shapes. One finding per line; the value itself is never returned.
 */
export function findSecrets(lines, localSecrets = []) {
  const problems = [];
  for (const { file, line, text } of lines) {
    const own = localSecrets.find(({ value }) => text.includes(value));
    if (own) {
      problems.push({ file, line, what: `contains the value of ${own.name} from your .env.local` });
      continue;
    }
    const shape = KEY_SHAPES.find(({ pattern }) => pattern.test(text));
    if (shape) problems.push({ file, line, what: `looks like ${shape.what}` });
  }
  return problems;
}

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function main() {
  const staged = git(["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"])
    .split("\0")
    .filter(Boolean);
  if (staged.length === 0) return;

  const problems = [];

  for (const path of staged.filter(isEnvFile)) {
    problems.push(`${path} is an env file. Only .env.example belongs in git.`);
  }

  if (staged.includes(".env.example")) {
    for (const name of filledSecrets(git(["show", ":.env.example"]))) {
      problems.push(`.env.example gives ${name} a value. It lists names only.`);
    }
  }

  const localSecrets = fs.existsSync(".env.local")
    ? secretsIn(fs.readFileSync(".env.local", "utf8"))
    : [];
  const diff = git(["diff", "--cached", "--unified=0", "--no-color", "--diff-filter=ACMR"]);
  for (const { file, line, what } of findSecrets(addedLines(diff), localSecrets)) {
    problems.push(`${file}, line ${line}: ${what}.`);
  }

  if (problems.length === 0) return;

  console.error("\nCommit stopped: it would put a secret in the repository.\n");
  for (const problem of problems) console.error(`  • ${problem}`);
  console.error(
    "\nNothing was committed. Take these out of the commit, then commit again." +
      "\nIf a real key has already been pushed, replace it at the vendor first: CONTRIBUTING.md, rule 1." +
      "\nIf this is a false alarm: git commit --no-verify\n",
  );
  process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
