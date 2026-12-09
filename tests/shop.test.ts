import { describe, expect, it } from "vitest";
import { relativeDay, rupees, seconds, spellGrams, whenText } from "@/lib/client/format";
import { SLOW_MS, speedStats } from "@/lib/shop/stats";
import {
  checkAlias,
  checkBusinessSetup,
  checkDistributorPatch,
  checkItem,
  checkNamedDistributor,
  checkNewShop,
  checkNote,
  checkShopPatch,
  checkShopSetup,
} from "@/lib/shop/validate";

describe("checkShopPatch", () => {
  it("accepts and tidies what a shop may change", () => {
    expect(checkShopPatch({ shop_name: "  Ramesh Kirana Store ", owner_phone: "98765 43210" })).toEqual({
      ok: true,
      value: { name: "Ramesh Kirana Store", owner_phone: "9876543210" },
    });
  });

  it("lets the owner's phone be cleared", () => {
    expect(checkShopPatch({ owner_phone: "" })).toEqual({ ok: true, value: { owner_phone: null } });
  });

  it("takes the languages a shop orders in, in the app's order, with a starting language among them", () => {
    expect(checkShopPatch({ languages: ["en-IN", "gu-IN", "gu-IN"], language_code: "gu-IN" })).toEqual({
      ok: true,
      value: { languages: ["gu-IN", "en-IN"], language_code: "gu-IN" },
    });
  });

  it.each([
    [{ languages: [], language_code: "hi-IN" }, "languages"],
    [{ languages: ["hi-IN", "pa-IN"], language_code: "hi-IN" }, "languages"],
    [{ languages: "hi-IN", language_code: "hi-IN" }, "languages"],
    [{ languages: ["hi-IN"], language_code: "gu-IN" }, "language_code"],
    [{ languages: ["hi-IN"] }, "language_code"],
    [{ language_code: "hi-IN" }, "languages"],
  ])("refuses languages that do not fit together: %j", (input, field) => {
    expect(checkShopPatch(input)).toEqual({ ok: false, field });
  });

  it("ignores the distributor's fields: a shop cannot change those", () => {
    expect(checkShopPatch({ whatsapp_number: "+919876543210" })).toEqual({ ok: false, field: "body" });
  });

  it.each([
    [{ shop_name: "" }, "shop_name"],
    [{ shop_name: "x".repeat(81) }, "shop_name"],
    [{ owner_phone: "12ab" }, "owner_phone"],
    [null, "body"],
  ])("rejects %o", (input, field) => {
    expect(checkShopPatch(input)).toEqual({ ok: false, field });
  });
});

describe("checkDistributorPatch", () => {
  it("accepts a name and a WhatsApp number with its country code", () => {
    expect(checkDistributorPatch({ name: "Gupta Traders", whatsapp_number: "+91 98765-43210" })).toEqual({
      ok: true,
      value: { name: "Gupta Traders", whatsapp_number: "+919876543210" },
    });
  });

  it.each([
    [{ name: 5 }, "name"],
    [{ whatsapp_number: "9876543210" }, "whatsapp_number"], // no country code
    [{ whatsapp_number: "+91" }, "whatsapp_number"],
    [{ whatsapp_number: "+0123456789" }, "whatsapp_number"],
    [{}, "body"],
  ])("rejects %o", (input, field) => {
    expect(checkDistributorPatch(input)).toEqual({ ok: false, field });
  });
});

describe("checkItem", () => {
  it("accepts a new item and tidies it", () => {
    expect(
      checkItem(
        { name: " Tata Salt ", unit: "packet", mrp: 28.456, pack_size: "1 kg", brand: "", case_size: 50 },
        true,
      ),
    ).toEqual({
      ok: true,
      value: { name: "Tata Salt", unit: "packet", mrp: 28.46, pack_size: "1 kg", brand: null, case_size: 50 },
    });
  });

  it("needs a name, a unit and a price to create an item", () => {
    expect(checkItem({ unit: "piece", mrp: 10 }, true)).toEqual({ ok: false, field: "name" });
    expect(checkItem({ name: "X", mrp: 10 }, true)).toEqual({ ok: false, field: "unit" });
    expect(checkItem({ name: "X", unit: "piece" }, true)).toEqual({ ok: false, field: "mrp" });
  });

  it("lets an edit change just one thing", () => {
    expect(checkItem({ mrp: 30 }, false)).toEqual({ ok: true, value: { mrp: 30 } });
    expect(checkItem({ case_size: null }, false)).toEqual({ ok: true, value: { case_size: null } });
    // Marking an item out of stock, and back.
    expect(checkItem({ in_stock: false }, false)).toEqual({ ok: true, value: { in_stock: false } });
    expect(checkItem({ in_stock: true }, false)).toEqual({ ok: true, value: { in_stock: true } });
  });

  it.each([
    [{ in_stock: "no" }, "in_stock"],
    [{ in_stock: null }, "in_stock"],
    [{ mrp: 0 }, "mrp"],
    [{ mrp: -5 }, "mrp"],
    [{ mrp: "28" }, "mrp"],
    [{ mrp: 1_000_000 }, "mrp"],
    [{ case_size: 0 }, "case_size"],
    [{ case_size: 2.5 }, "case_size"],
    [{ unit: "truckload" }, "unit"],
    [{ name: "" }, "name"],
    [{ brand: "x".repeat(61) }, "brand"],
    [{}, "body"],
  ])("rejects the edit %o", (input, field) => {
    expect(checkItem(input, false)).toEqual({ ok: false, field });
  });
});

describe("checkNewShop and checkNote", () => {
  it("needs a shop's name and its owner's mobile number, in international form", () => {
    expect(checkNewShop({ shop_name: "Sharma General Store", owner_phone: "98765 43210" })).toEqual({
      ok: true,
      value: { name: "Sharma General Store", phone: "+919876543210" },
    });
    expect(checkNewShop({ shop_name: "Sharma General Store" })).toEqual({ ok: false, field: "owner_phone" });
    expect(checkNewShop({ shop_name: "" })).toEqual({ ok: false, field: "shop_name" });
    expect(checkNewShop({ shop_name: "S", owner_phone: "abc" })).toEqual({ ok: false, field: "owner_phone" });
  });

  it("treats an empty note as no note and rejects one that is too long", () => {
    expect(checkNote("")).toBeNull();
    expect(checkNote(undefined)).toBeNull();
    expect(checkNote(" Delivery tomorrow ")).toBe("Delivery tomorrow");
    expect(checkNote("x".repeat(301))).toBeUndefined();
    expect(checkNote(42)).toBeUndefined();
  });
});

describe("checkAlias", () => {
  it("lower-cases and tidies a spoken name", () => {
    expect(checkAlias("  Surf   छोटा ")).toBe("surf छोटा");
  });

  it("rejects one that is too short, too long or not text", () => {
    expect(checkAlias("a")).toBeNull();
    expect(checkAlias("x".repeat(61))).toBeNull();
    expect(checkAlias(42)).toBeNull();
  });
});

describe("speedStats", () => {
  it("has nothing to say about no data", () => {
    expect(speedStats([])).toEqual({
      samples: 0,
      median_stt_ms: null,
      median_parse_ms: null,
      median_total_ms: null,
      p95_total_ms: null,
      slow: 0,
    });
  });

  it("takes medians and counts what misses the target", () => {
    const rows = [
      { stt_ms: 400, parse_ms: 2000 },
      { stt_ms: 300, parse_ms: 1800 },
      { stt_ms: 500, parse_ms: 3200 }, // 3.7 s: slow
      { stt_ms: 350, parse_ms: null }, // a question: heard but not parsed
    ];
    const stats = speedStats(rows);
    expect(stats.samples).toBe(4);
    expect(stats.median_stt_ms).toBe(350);
    expect(stats.median_parse_ms).toBe(2000);
    expect(stats.median_total_ms).toBe(2400);
    expect(stats.p95_total_ms).toBe(3700);
    expect(stats.slow).toBe(1);
    expect(SLOW_MS).toBe(3000);
  });
});

describe("format", () => {
  it("writes money the Indian way", () => {
    expect(rupees(18400.4)).toBe("₹18,400");
    expect(rupees(123456)).toBe("₹1,23,456");
    expect(rupees(null)).toBe("—");
  });

  it("writes durations in seconds", () => {
    expect(seconds(408)).toBe("0.4 s");
    expect(seconds(2553)).toBe("2.6 s");
    expect(seconds(null)).toBe("—");
  });

  it("describes a day relative to today", () => {
    const now = new Date(2026, 10, 21, 14, 0);
    expect(relativeDay(new Date(2026, 10, 21, 9, 0).toISOString(), "hinglish", now)).toBe("Aaj");
    expect(relativeDay(new Date(2026, 10, 20, 23, 0).toISOString(), "hinglish", now)).toBe("Kal");
    expect(relativeDay(new Date(2026, 10, 14, 21, 45).toISOString(), "hinglish", now)).toBe("7 din pehle");
    expect(relativeDay(new Date(2026, 10, 14, 21, 45).toISOString(), "gu", now)).toBe("7 દિવસ પહેલાં");
    expect(relativeDay(new Date(2026, 10, 14, 21, 45).toISOString(), "en", now)).toBe("7 days ago");
    expect(relativeDay(new Date(2026, 8, 1).toISOString(), "en", now)).toBe("1 Sept");
  });

  it("writes times in English for the distributor", () => {
    const now = new Date(2026, 10, 21, 14, 0);
    expect(whenText(new Date(2026, 10, 21, 9, 5).toISOString(), "en", now)).toBe("Today, 9:05 am");
    expect(whenText(new Date(2026, 10, 20, 21, 45).toISOString(), "en", now)).toBe("Yesterday, 9:45 pm");
    expect(whenText(new Date(2026, 10, 14, 21, 45).toISOString(), "en", now)).toBe("14 Nov, 9:45 pm");
    expect(whenText(null, "en", now)).toBe("—");
  });
});

describe("spellGrams", () => {
  it("writes gram in full, and leaves names and other units alone", () => {
    expect(spellGrams("Parle-G 65 g")).toBe("Parle-G 65 gram");
    expect(spellGrams("70 g या 280g?")).toBe("70 gram या 280 gram?");
    expect(spellGrams("Surf Excel Matic 1 kg")).toBe("Surf Excel Matic 1 kg");
    expect(spellGrams("Frooti 150 ml")).toBe("Frooti 150 ml");
  });
});

describe("the setup screens' checks (Plan 04)", () => {
  it("takes a free-text address on either side, and lets it be cleared", () => {
    expect(checkShopPatch({ address: "  Station Road, Anand " })).toEqual({ ok: true, value: { address: "Station Road, Anand" } });
    expect(checkShopPatch({ address: "" })).toEqual({ ok: true, value: { address: null } });
    expect(checkShopPatch({ address: "x".repeat(301) })).toEqual({ ok: false, field: "address" });
    expect(checkDistributorPatch({ address: "GIDC, Vithal Udyognagar" })).toEqual({
      ok: true,
      value: { address: "GIDC, Vithal Udyognagar" },
    });
  });

  it("needs a shop's name, address and languages on its first screen", () => {
    const shop = { shop_name: "Patel Kirana", address: "Station Road, Anand", languages: ["gu-IN", "hi-IN"], language_code: "gu-IN" };
    expect(checkShopSetup(shop)).toEqual({
      ok: true,
      value: { name: "Patel Kirana", address: "Station Road, Anand", languages: ["hi-IN", "gu-IN"], language_code: "gu-IN" },
    });
    expect(checkShopSetup({ ...shop, shop_name: undefined })).toEqual({ ok: false, field: "shop_name" });
    expect(checkShopSetup({ ...shop, address: "" })).toEqual({ ok: false, field: "address" });
    expect(checkShopSetup({ shop_name: "Patel Kirana", address: "Anand" })).toEqual({ ok: false, field: "languages" });
  });

  it("needs a business's name, address and WhatsApp number on its first screen", () => {
    const business = { name: "Patel Agencies", address: "GIDC, Anand", whatsapp_number: "+91 98250 00000" };
    expect(checkBusinessSetup(business)).toEqual({
      ok: true,
      value: { name: "Patel Agencies", address: "GIDC, Anand", whatsapp_number: "+919825000000" },
    });
    expect(checkBusinessSetup({ ...business, address: " " })).toEqual({ ok: false, field: "address" });
    expect(checkBusinessSetup({ ...business, whatsapp_number: undefined })).toEqual({ ok: false, field: "whatsapp_number" });
  });

  it("takes a missing distributor's name, address if known, and mobile number", () => {
    expect(checkNamedDistributor({ name: "Shah Traders", address: "", phone: "098250 11111" })).toEqual({
      ok: true,
      value: { name: "Shah Traders", address: null, phone: "+919825011111" },
    });
    expect(checkNamedDistributor({ name: "Shah Traders", phone: "12345" })).toEqual({ ok: false, field: "phone" });
    expect(checkNamedDistributor({ phone: "9825011111" })).toEqual({ ok: false, field: "name" });
  });
});
