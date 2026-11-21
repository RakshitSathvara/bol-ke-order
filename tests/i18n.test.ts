import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DISTRIBUTOR_STATUS_LABEL, STATUS_LABEL } from "@/lib/client/format";
import { DEFAULT_LANG, translate } from "@/lib/i18n";
import { EN, HI } from "@/lib/i18n/dictionary";

const DEVANAGARI = /[ऀ-ॿ]/;

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const FILES = [...sources("app"), ...sources("components")].map((path) => ({
  path,
  // Comments are not on screen.
  code: readFileSync(path, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\s\/\/ .*$/gm, ""),
}));

describe("translate", () => {
  it("starts in English", () => {
    expect(DEFAULT_LANG).toBe("en");
  });

  it("looks text up in the other language and leaves its own alone", () => {
    expect(translate("en", "सुनाइये")).toBe("Read it back");
    expect(translate("hi", "सुनाइये")).toBe("सुनाइये");
    expect(translate("hi", "Add item")).toBe("Item जोड़िये");
    expect(translate("en", "Add item")).toBe("Add item");
  });

  it("fills in values", () => {
    expect(translate("en", "नमस्ते, {name}", { name: "Ramesh" })).toBe("Hello, Ramesh");
    expect(translate("hi", "Show more ({n} left)", { n: 12 })).toBe("और दिखाइये (12 बाकी)");
    expect(translate("en", "{n} items", { n: 3 })).toBe("3 items");
  });

  it("shows text it does not know as written, such as what the server said", () => {
    expect(translate("en", "कुल 3 items हैं। भेज दूं?")).toBe("कुल 3 items हैं। भेज दूं?");
    expect(translate("hi", "Parle-G 70 g")).toBe("Parle-G 70 g");
  });

  it("leaves a placeholder alone when no value is given for it", () => {
    expect(translate("en", "{n} items", {})).toBe("{n} items");
  });
});

describe("dictionary", () => {
  it("keeps every placeholder in both languages", () => {
    const names = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join();
    for (const [from, to] of [...Object.entries(EN), ...Object.entries(HI)]) {
      expect(names(to), from).toBe(names(from));
    }
  });

  it("has English for every Hindi string in the screens", () => {
    // What the app says aloud or asks the shopkeeper to say stays Hindi on purpose.
    const spoken = (code: string) =>
      code.replace(/\bsay\("[^"]*"\)/g, "").replace(/\bsay: "[^"]*"/g, "");
    const missing: string[] = [];
    for (const { path, code } of FILES) {
      if (path.endsWith("LanguageSwitch.tsx")) continue; // names each language in its own script
      for (const match of spoken(code).matchAll(/"((?:[^"\\\n]|\\.)*)"/g)) {
        const text = match[1];
        if (DEVANAGARI.test(text) && !(text in EN)) missing.push(`${path}: ${text}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("has no Hindi left outside t() in the markup", () => {
    const loose: string[] = [];
    for (const { path, code } of FILES) {
      for (const match of code.matchAll(/>([^<>{}"`]*[ऀ-ॿ][^<>{}"`]*)</g)) {
        loose.push(`${path}: ${match[1].trim()}`);
      }
    }
    expect(loose).toEqual([]);
  });

  it("has no Hindi left outside t() in attributes", () => {
    const loose: string[] = [];
    for (const { path, code } of FILES) {
      if (path.endsWith("LanguageSwitch.tsx")) continue;
      for (const match of code.matchAll(/\s[\w-]+="([^"]*[\u0900-\u097F][^"]*)"/g)) {
        loose.push(`${path}: ${match[1]}`);
      }
    }
    expect(loose).toEqual([]);
  });

  it("has Hindi for every English string passed to t()", () => {
    const missing: string[] = [];
    for (const { path, code } of FILES) {
      for (const match of code.matchAll(/\bt\(\s*"((?:[^"\\\n]|\\.)*)"/g)) {
        const text = match[1];
        if (!DEVANAGARI.test(text) && !(text in HI)) missing.push(`${path}: ${text}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("covers both sites' order statuses", () => {
    for (const label of Object.values(STATUS_LABEL)) expect(EN[label], label).toBeTruthy();
    for (const label of Object.values(DISTRIBUTOR_STATUS_LABEL)) expect(HI[label], label).toBeTruthy();
  });
});
