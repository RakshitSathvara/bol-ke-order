import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { catalogueIdForCode } from "@/domain/catalogueId.mjs";
import { UNITS, type OrderLine, type ParsedOrder } from "@/domain/schema";
import {
  askedButInNoCatalogue,
  buildCandidates,
  matchUnresolved,
  oneRowPerProduct,
  supabaseMatchFn,
} from "@/lib/match/matcher";
import { MAX_PHRASES, packLabel, packOf, packsIn, samePack, splitPhrases } from "@/lib/match/phrases";

describe("splitPhrases", () => {
  it.each([
    ["Parle-G छोटा 2 carton, Surf Excel 1 kg 12 piece, Amul butter खतम", ["parle-g छोटा", "surf excel 1 kg", "amul butter"]],
    ["Hello, मुझे 2 Parle-G का छोटा packet चाहिए और 1 बड़ा packet।", ["parle-g छोटा", "parle-g बड़ा"]],
    ["Frooti छोटा 2 carton और बड़ा 1 carton", ["frooti छोटा", "frooti बड़ा"]],
    ["Red Label चाय 250 gram 10 packet और 500 gram 5 packet", ["red label चाय 250 g", "red label चाय 500 g"]],
    ["Red Label चाय 250 gram 10 packet", ["red label चाय 250 g"]],
    ["Fortune तेल 1 litre 10 piece और Aashirvaad आटा 5 kg 4 packet", ["fortune तेल 1 litre", "aashirvaad आटा 5 kg"]],
    ["Maggi 2 पेटी और Kurkure 1 पेटी", ["maggi", "kurkure"]],
    ["Lux साबुन 3 दर्जन", ["lux साबुन"]],
    ["Nirma दो carton", ["nirma"]],
    ["Parle-G 10", ["parle-g"]],
    ["चीनी 50 kg", ["चीनी 50 kg"]],
    ["Colgate 10 piece, नहीं नहीं 20 piece", ["colgate"]],
    ["Thums Up 2 Ltr 1 carton", ["thums up 2 litre"]],
  ])("%s", (transcript, expected) => {
    expect(splitPhrases(transcript)).toEqual(expected);
  });

  // Gujarati clips come back in Gujarati script (Plan 03, step 5).
  it.each([
    ["Parle-G નાના 2 carton", ["parle-g small"]],
    ["ખાંડ 50 kg", ["sugar 50 kg"]],
    ["Tata મીઠું 1 કિલો 20 પેકેટ", ["tata salt 1 kg"]],
    ["Maggi બે carton અને Kurkure ત્રણ પેટી", ["maggi", "kurkure"]],
    ["Frooti નાની 2 carton અને મોટી 1 carton", ["frooti small", "frooti large"]],
    ["મને Amul ઘી 1 લીટર 5 નંગ જોઈએ છે", ["amul ghee 1 litre"]],
  ])("%s, in Gujarati", (transcript, expected) => {
    expect(splitPhrases(transcript)).toEqual(expected);
  });

  it("returns nothing for filler, bare numbers or a pack with no product", () => {
    expect(splitPhrases("હા બસ")).toEqual([]);
    expect(splitPhrases("हाँ बस इतना ही")).toEqual([]);
    expect(splitPhrases("Hello, आज का order लिखो")).toEqual([]);
    expect(splitPhrases("1 kg 12 piece")).toEqual([]);
    expect(splitPhrases("")).toEqual([]);
  });

  it("drops repeats and caps the number of phrases", () => {
    expect(splitPhrases("Maggi 2 carton, Maggi 3 carton")).toEqual(["maggi"]);
    const many = Array.from({ length: 30 }, (_, i) => `item${String.fromCharCode(97 + i)} 1 carton`).join(", ");
    expect(splitPhrases(many)).toHaveLength(MAX_PHRASES);
  });
});

describe("packOf", () => {
  it("reads the pack size in an answer to 'which pack?'", () => {
    expect(packOf("1 kg.")).toEqual({ amount: 1000, base: "g" });
    expect(packOf("70 ग्राम।")).toEqual({ amount: 70, base: "g" });
    expect(packOf("500ml")).toEqual({ amount: 500, base: "ml" });
    expect(packOf("१ किलो")).toEqual({ amount: 1000, base: "g" });
    expect(packOf("1.5 litre वाला")).toEqual({ amount: 1500, base: "ml" });
  });

  it("finds none in words that only count", () => {
    expect(packOf("Maggi 2 carton")).toBeNull();
    expect(packOf("kilogram")).toBeNull();
    expect(packOf("")).toBeNull();
  });

  it("finds every pack in an answer, with how many of each when it is said", () => {
    expect(packsIn("एक 70 ग्राम वाला और एक 280 ग्राम वाला")).toEqual([
      { count: 1, pack: { amount: 70, base: "g" } },
      { count: 1, pack: { amount: 280, base: "g" } },
    ]);
    expect(packsIn("70 gram aur 280 gram")).toEqual([
      { count: null, pack: { amount: 70, base: "g" } },
      { count: null, pack: { amount: 280, base: "g" } },
    ]);
    expect(packsIn("2 packet 70 gram wale, 3 packet 280 gram wale")).toEqual([
      { count: 2, pack: { amount: 70, base: "g" } },
      { count: 3, pack: { amount: 280, base: "g" } },
    ]);
    // "दे दो" is "give", not two.
    expect(packsIn("70 ग्राम वाला दे दो")).toEqual([{ count: null, pack: { amount: 70, base: "g" } }]);
    expect(packsIn("Maggi 2 carton")).toEqual([]);
  });

  it("writes a pack the way the catalogue does", () => {
    expect(packLabel({ amount: 1000, base: "g" })).toBe("1 kg");
    expect(packLabel({ amount: 70, base: "g" })).toBe("70 g");
    expect(packLabel({ amount: 1500, base: "ml" })).toBe("1.5 litre");
    expect(packLabel({ amount: 500, base: "ml" })).toBe("500 ml");
  });

  it("compares packs however they are written", () => {
    expect(samePack(packOf("500 g"), packOf("0.5 kg"))).toBe(true);
    expect(samePack(packOf("1 litre"), packOf("1000 ml"))).toBe(true);
    expect(samePack(packOf("1 kg"), packOf("1 litre"))).toBe(false);
    expect(samePack(packOf("1 kg"), null)).toBe(false);
  });
});

describe("buildCandidates", () => {
  it("looks up each phrase and collects every offered id", async () => {
    const match = vi.fn(async (phrase: string) =>
      phrase === "maggi"
        ? [
            { catalogue_item_id: "a", label: "Maggi 70 g", score: 1 },
            { catalogue_item_id: "b", label: "Maggi 280 g", score: 1 },
          ]
        : [],
    );
    const result = await buildCandidates("Maggi 2 carton और Xyzzy 1 carton", match);
    expect(match.mock.calls.map(([phrase]) => phrase)).toEqual(["maggi", "xyzzy"]);
    expect(Object.keys(result.candidates)).toEqual(["maggi"]);
    expect([...result.candidateIds]).toEqual(["a", "b"]);
  });
});

describe("catalogue", () => {
  const [header, ...rows] = fs
    .readFileSync("domain/catalogue.csv", "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split(","));

  it("has the expected columns and about 200 valid rows", () => {
    expect(header).toEqual([
      "code", "brand", "name", "variant", "pack_size", "unit", "mrp", "case_size", "aliases", "distributors", "category",
    ]);
    expect(rows.length).toBeGreaterThanOrEqual(200);
    expect(new Set(rows.map((row) => row[0])).size).toBe(rows.length);
    for (const row of rows) {
      expect(row).toHaveLength(header.length);
      expect(row[0]).toMatch(/^BKO-\d{4}$/);
      expect(row[2]).not.toBe("");
      expect(UNITS).toContain(row[5]);
      expect(Number(row[6])).toBeGreaterThan(0);
      expect(row[8]).not.toBe("");
      expect(row[9]).toMatch(/^(sharma|gupta|sharma\|gupta)$/);
      // For the two pickers (Plan 04, steps 8 and 9).
      expect(row[10]).not.toBe("");
    }
  });

  it("gives each distributor 120 products, 30 of them stocked by both (Activity 2)", () => {
    const stockists = rows.map((row) => row[9].split("|"));
    expect(stockists.filter((who) => who.includes("sharma"))).toHaveLength(120);
    expect(stockists.filter((who) => who.includes("gupta"))).toHaveLength(120);
    expect(stockists.filter((who) => who.length === 2)).toHaveLength(30);
  });

  it("derives a stable, valid id from each code", () => {
    const id = catalogueIdForCode("BKO-0001");
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(catalogueIdForCode("BKO-0001")).toBe(id);
    expect(catalogueIdForCode("BKO-0002")).not.toBe(id);
  });
});

describe("oneRowPerProduct", () => {
  const row = (catalogue_item_id: string, distributor: string, score: number, key: string | null = "BKO-0001") => ({
    catalogue_item_id,
    label: "Maggi Noodles 70 g",
    score,
    item_distributor_id: distributor,
    item_product_key: key,
  });

  it("gives a product both distributors stock once, the better-scoring row", () => {
    expect(oneRowPerProduct([row("sharma-maggi", "sharma", 0.8), row("gupta-maggi", "gupta", 0.9)], ["sharma", "gupta"]))
      .toEqual([{ catalogue_item_id: "gupta-maggi", label: "Maggi Noodles 70 g", score: 0.9 }]);
  });

  it("breaks a tie by the shop's order of distributors", () => {
    const rows = [row("gupta-maggi", "gupta", 1), row("sharma-maggi", "sharma", 1)];
    expect(oneRowPerProduct(rows, ["sharma", "gupta"])[0].catalogue_item_id).toBe("sharma-maggi");
    expect(oneRowPerProduct(rows, ["gupta", "sharma"])[0].catalogue_item_id).toBe("gupta-maggi");
  });

  it("keeps different products apart, best first", () => {
    const rows = [row("sharma-parle", "sharma", 0.5, "BKO-0002"), row("gupta-surf", "gupta", 0.7, null), row("sharma-maggi", "sharma", 0.6)];
    expect(oneRowPerProduct(rows, ["sharma", "gupta"]).map((candidate) => candidate.catalogue_item_id)).toEqual([
      "gupta-surf",
      "sharma-maggi",
      "sharma-parle",
    ]);
  });
});

describe("supabaseMatchFn", () => {
  it("searches every distributor's catalogue at once and returns five products at most", async () => {
    const rows = Array.from({ length: 12 }, (_, index) => ({
      catalogue_item_id: `row-${index}`,
      label: `Item ${index}`,
      score: 1 - index / 20,
      item_distributor_id: index % 2 ? "gupta" : "sharma",
      item_product_key: `KEY-${Math.floor(index / 2)}`,
    }));
    const rpc = vi.fn(async () => ({ data: rows, error: null }));
    const match = supabaseMatchFn({ rpc } as unknown as Parameters<typeof supabaseMatchFn>[0], ["sharma", "gupta"], "shop");
    const candidates = await match("maggi");
    expect(rpc).toHaveBeenCalledWith("match_catalogue_many", {
      p_distributor_ids: ["sharma", "gupta"],
      p_phrase: "maggi",
      p_shop_id: "shop",
      p_limit: 10,
    });
    expect(candidates.map((candidate) => candidate.catalogue_item_id)).toEqual(["row-0", "row-2", "row-4", "row-6", "row-8"]);
  });
});

describe("matchUnresolved", () => {
  const parsedLine = (overrides: Partial<OrderLine> = {}): OrderLine => ({
    raw_phrase: "250 g वाला",
    brand: "Parle",
    item: "Parle-G",
    variant: null,
    pack_size: "250 g",
    quantity: 1,
    unit: "packet",
    needs_quantity: false,
    catalogue_item_id: null,
    confidence: 0.7,
    replaces_line_index: 0,
    ...overrides,
  });
  const order = (lines: OrderLine[], asked: number[] = []): ParsedOrder => ({
    lines,
    clarifications: asked.map((line_index) => ({ line_index, question_hi: "कौन सा?", options: [] })),
    removes_line_indexes: [],
  });
  const candidate = (id: string, score: number) => ({ catalogue_item_id: id, label: id, score });

  it("ties an understood line to the one catalogue item that clearly fits", async () => {
    const asked: string[] = [];
    const result = await matchUnresolved(order([parsedLine()]), async (phrase) => {
      asked.push(phrase);
      return [candidate("parle-g-250", 0.92), candidate("parle-g-65", 0.61)];
    });
    // It looks up the product and pack the model wrote, not the words he said.
    expect(asked).toEqual(["parle-g 250 g"]);
    expect(result.lines[0].catalogue_item_id).toBe("parle-g-250");
    expect(result.lines[0].replaces_line_index).toBe(0);
  });

  it("leaves the line unmatched when two items fit about equally, or none fits well", async () => {
    const close = await matchUnresolved(order([parsedLine()]), async () => [
      candidate("a", 0.8),
      candidate("b", 0.78),
    ]);
    expect(close.lines[0].catalogue_item_id).toBeNull();
    const weak = await matchUnresolved(order([parsedLine()]), async () => [candidate("a", 0.4)]);
    expect(weak.lines[0].catalogue_item_id).toBeNull();
  });

  it("does not touch a line that carries a question, or one already matched", async () => {
    const lookups = vi.fn(async () => [candidate("x", 0.99)]);
    const result = await matchUnresolved(
      order([parsedLine(), parsedLine({ catalogue_item_id: "kept" })], [0]),
      lookups,
    );
    expect(lookups).not.toHaveBeenCalled();
    expect(result.lines.map((line) => line.catalogue_item_id)).toEqual([null, "kept"]);
  });

  it("keeps the order as it was if the lookup fails", async () => {
    const result = await matchUnresolved(order([parsedLine()]), async () => {
      throw new Error("database down");
    });
    expect(result.lines[0].catalogue_item_id).toBeNull();
  });
});

describe("askedButInNoCatalogue", () => {
  const parsedLine = (item: string, catalogue_item_id: string | null = null): OrderLine => ({
    raw_phrase: `${item} 5 kg`,
    brand: null,
    item,
    variant: null,
    pack_size: null,
    quantity: 5,
    unit: "kg",
    needs_quantity: false,
    catalogue_item_id,
    confidence: 0.4,
    replaces_line_index: null,
  });
  const order = (lines: OrderLine[], asked: number[]): ParsedOrder => ({
    lines,
    clarifications: asked.map((line_index) => ({ line_index, question_hi: "फिर से बोलिए", options: [] })),
    removes_line_indexes: [],
  });
  // Scores as the local catalogue gives them: "दाल" alone brings Chana Dal close.
  const scores: Record<string, number> = { "उड़द दाल": 0.33, "surf excel": 1 };
  const match = async (phrase: string) =>
    phrase in scores ? [{ catalogue_item_id: "x", label: "x", score: scores[phrase] }] : [];

  it("finds the asked-about lines whose product no catalogue has anything close to", async () => {
    const parsed = order(
      [parsedLine("उड़द दाल"), parsedLine("Surf Excel"), parsedLine("Foo Bar"), parsedLine("Maggi", "maggi-70")],
      [0, 1, 2, 3],
    );
    expect([...(await askedButInNoCatalogue(parsed, match))].sort()).toEqual([0, 2]);
  });

  it("leaves alone a line with no question, and any line when the lookup fails", async () => {
    expect((await askedButInNoCatalogue(order([parsedLine("उड़द दाल")], []), match)).size).toBe(0);
    const failing = async () => {
      throw new Error("database down");
    };
    expect((await askedButInNoCatalogue(order([parsedLine("उड़द दाल")], [0]), failing)).size).toBe(0);
  });
});

describe("categories", () => {
  it("gives every product in the catalogue file one of the pickers' categories", async () => {
    const { CATEGORIES } = await import("@/domain/categories");
    const rows = fs.readFileSync("domain/catalogue.csv", "utf8").trim().split("\n").slice(1);
    for (const row of rows) expect(CATEGORIES as readonly string[]).toContain(row.split(",").at(-1));
  });
});
