import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { COUNTED, EXAMPLES, NOTICE, STATUS } from "@/app/store/(app)/desk/text";
import { SIGN_IN_TEXT } from "@/components/SignIn";
import { CATEGORIES } from "@/domain/categories";
import { STATUS_ALERT_TEXT } from "@/components/StatusAlerts";
import { STORE_NAV } from "@/components/StoreShell";
import { DELTA } from "@/components/ui";
import { STATUS_LABEL } from "@/lib/client/format";
import { DEFAULT_LANG, translate } from "@/lib/i18n";
import { EN, GU, HINGLISH } from "@/lib/i18n/dictionary";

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
  it("starts in Hinglish (Plan 03, decision 3)", () => {
    expect(DEFAULT_LANG).toBe("hinglish");
  });

  it("looks text up in each language", () => {
    expect(translate("hinglish", "Start speaking")).toBe("Bolna shuru karein");
    expect(translate("gu", "Start speaking")).toBe("બોલવાનું શરૂ કરો");
    expect(translate("en", "Start speaking")).toBe("Start speaking");
    expect(translate("en", "सुनाइये")).toBe("Read it back");
    expect(translate("hinglish", "नया")).toBe("Naya");
  });

  it("falls back to English for a screen not translated yet", () => {
    expect(translate("hinglish", "Add item")).toBe("Add item");
    expect(translate("gu", "सुनाइये")).toBe("Read it back");
  });

  it("fills in values", () => {
    expect(translate("en", "नमस्ते, {name}", { name: "Ramesh" })).toBe("Hello, Ramesh");
    expect(translate("hinglish", "{n} items · about {amount}", { n: 3, amount: "₹50" })).toBe("3 item · lagbhag ₹50");
    expect(translate("gu", "Order sent to {name}", { name: "Gupta Agency" })).toBe("Gupta Agency ને order મોકલી દીધો");
  });

  it("shows text it does not know as written, such as what the server said", () => {
    expect(translate("en", "कुल 3 items हैं। भेज दूं?")).toBe("कुल 3 items हैं। भेज दूं?");
    expect(translate("gu", "Parle-G 70 g")).toBe("Parle-G 70 g");
    expect(translate("hinglish", "constructor")).toBe("constructor");
  });

  it("leaves a placeholder alone when no value is given for it", () => {
    expect(translate("en", "{n} items", {})).toBe("{n} items");
  });
});

describe("dictionary", () => {
  it("keeps every placeholder in every language", () => {
    const names = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join();
    for (const [from, to] of [...Object.entries(EN), ...Object.entries(HINGLISH), ...Object.entries(GU)]) {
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

  it("has Hinglish and Gujarati for everything on the front page, the order page, the store's frame, sign-in and setup", () => {
    const files = [
      "components/Landing.tsx",
      "app/store/(app)/OrderDesk.tsx",
      "app/store/(app)/desk/LineRow.tsx",
      "app/store/(app)/desk/stages.tsx",
      "components/StoreShell.tsx",
      "components/PortalShell.tsx",
      "components/StatusAlerts.tsx",
      "components/OfflineBanner.tsx",
      // Sign-in and the store's setup (Plan 04, step 10), with what they show.
      "components/SignIn.tsx",
      "components/DemoBar.tsx",
      "components/SetupFrame.tsx",
      "app/store/setup/StoreSetup.tsx",
      "components/LanguagesPicker.tsx",
      "components/StoreLinks.tsx",
      "components/ProductPicker.tsx",
      "components/ShopItemsPicker.tsx",
    ];
    const texts = new Set<string>([
      ...EXAMPLES.map((example) => example.does),
      ...Object.values(NOTICE),
      ...Object.values(STATUS),
      ...Object.values(COUNTED).flatMap((forms) => [forms.one, forms.many]),
      ...STORE_NAV.map((item) => item.label),
      ...Object.values(DELTA).map((delta) => delta.label),
      ...Object.values(STATUS_ALERT_TEXT),
      // The link to the other site, in PortalShell.
      "Distributor dashboard",
      "Distributor",
      "Shop dashboard",
      "Shop",
      // Chosen in code rather than written inside t(), on the sign-in and setup screens.
      ...SIGN_IN_TEXT,
      ...CATEGORIES,
      "Joined: request sent",
      "Noted",
      "Linked",
      "Waiting for an answer",
      "Declined",
      "Enter the name.",
      "The address is too long.",
      "This number is a shop's, not a distributor's.",
      "Enter the shop's name.",
      "Enter the address.",
      "Choose at least one language.",
    ]);
    for (const path of files) {
      for (const match of readFileSync(path, "utf8").matchAll(/\bt\(\s*"((?:[^"\\\n]|\\.)*)"/g)) texts.add(match[1]);
    }
    const missing = [...texts].filter((text) => !(text in HINGLISH) || !(text in GU));
    expect(missing).toEqual([]);
  });

  it("has English for the shop's order statuses", () => {
    for (const label of Object.values(STATUS_LABEL)) expect(EN[label], label).toBeTruthy();
  });
});
