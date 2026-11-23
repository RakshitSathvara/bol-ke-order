import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { MAX_KEYTERMS, buildKeyterms, keytermFor, type NamedItem } from "@/domain/keyterms";

describe("keytermFor", () => {
  it("uses the brand when the name starts with it", () => {
    expect(keytermFor("Britannia", "Britannia Good Day")).toBe("Britannia");
    expect(keytermFor("Surf Excel", "Surf Excel Easy Wash")).toBe("Surf Excel");
    expect(keytermFor("Haldiram", "Haldiram's Bhujia Sev")).toBe("Haldiram");
    expect(keytermFor("Horlicks", "Horlicks")).toBe("Horlicks");
  });

  it("uses the product's own name when it is not called by its brand", () => {
    // "Parle-G" starts with the letters of "Parle" but is its own name.
    expect(keytermFor("Parle", "Parle-G")).toBe("Parle-G");
    expect(keytermFor("PepsiCo", "Kurkure")).toBe("Kurkure");
    expect(keytermFor("Coca-Cola", "Thums Up")).toBe("Thums Up");
    expect(keytermFor("Fair & Lovely", "Glow & Lovely Cream")).toBe("Glow & Lovely");
  });

  it("stops the name before a number or a word that only describes the product", () => {
    expect(keytermFor("Nestle", "Maggi 2-Minute Noodles")).toBe("Maggi");
    expect(keytermFor("Nestle", "Maggi Tomato Ketchup")).toBe("Maggi");
    expect(keytermFor("Brooke Bond", "Red Label Tea")).toBe("Red Label");
    expect(keytermFor("Nestle", "Nescafe Classic Coffee")).toBe("Nescafe Classic");
  });

  it("gives no hint for unbranded staples, and falls back to the brand for an odd name", () => {
    expect(keytermFor("Loose", "Sugar")).toBeNull();
    expect(keytermFor("Loose", "Toor Dal")).toBeNull();
    expect(keytermFor("Acme", "500 g Tea")).toBe("Acme");
    expect(keytermFor(null, "Parle-G")).toBe("Parle-G");
  });
});

describe("buildKeyterms", () => {
  const item = (id: string, brand: string, name: string): NamedItem => ({ id, brand, name });
  const items = [
    item("1", "Amul", "Amul Butter"),
    item("2", "Amul", "Amul Ghee"),
    item("3", "Amul", "Amul Cheese Slices"),
    item("4", "Parle", "Parle-G"),
    item("5", "Parle", "Parle Monaco"),
    item("6", "Parle", "Parle Krackjack"),
    item("7", "Nestle", "Maggi 2-Minute Noodles"),
    item("8", "Loose", "Sugar"),
  ];

  it("lists each name once, the ones covering most items first", () => {
    expect(buildKeyterms(items)).toEqual(["Amul", "Parle", "Parle-G", "Maggi"]);
  });

  it("puts what this shop orders ahead of everything else", () => {
    const ordered = new Map([["7", 5], ["4", 2]]);
    expect(buildKeyterms(items, ordered)).toEqual(["Maggi", "Parle-G", "Amul", "Parle"]);
  });

  it("never returns more than the vendor accepts", () => {
    const many = Array.from({ length: 120 }, (_, i) => item(`x${i}`, `Brand${i}`, `Brand${i} Soap`));
    expect(buildKeyterms(many)).toHaveLength(MAX_KEYTERMS);
  });

  it("covers the names that were misheard, from the catalogue file as it is", () => {
    const rows = fs
      .readFileSync("domain/catalogue.csv", "utf8")
      .replace(/\r/g, "")
      .trim()
      .split("\n")
      .slice(1)
      .map((line, index) => {
        const cells = line.split(",");
        return item(String(index), cells[1], cells[2]);
      });
    const terms = buildKeyterms(rows);
    expect(terms).toHaveLength(MAX_KEYTERMS);
    expect(terms).toEqual(expect.arrayContaining(["Parle-G", "Surf Excel", "Maggi", "Amul", "Red Label"]));
    expect(new Set(terms).size).toBe(terms.length);
  });
});
