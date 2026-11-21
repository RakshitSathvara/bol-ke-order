import { describe, expect, it } from "vitest";
import type { CatalogueInfo } from "@/lib/orders/compute";
import {
  isPackQuestion,
  isPriceQuestion,
  packAnswer,
  priceAnswer,
  questionKind,
  quotableUnit,
  readPriceQuestion,
} from "@/lib/orders/price";

describe("isPriceQuestion", () => {
  it.each([
    "1 carton के कितने रुपये हैं?",
    "Surf Excel का दाम क्या है",
    "Maggi कितने का है?",
    "Parle-G का rate बताओ",
    "यह कितने की है",
    "Amul butter ka price kya hai",
  ])("%s is a price question", (said) => {
    expect(isPriceQuestion(said)).toBe(true);
  });

  it.each([
    "Parle-G छोटा 2 carton",
    "Dairy Milk 10 rupee वाला 2 box",
    "Surf Excel 1 kg 12 piece",
    "Matic",
    "26",
    "बस इतना ही",
    "Maggi 5 नहीं 8 carton कर दो",
  ])("%s is not a price question", (said) => {
    expect(isPriceQuestion(said)).toBe(false);
  });
});

describe("readPriceQuestion", () => {
  it.each([
    ["1 carton के कितने रुपये हैं?", { unit: "carton", productPhrase: null }],
    ["Surf Excel का दाम क्या है", { unit: null, productPhrase: "surf excel" }],
    ["Maggi की 1 पेटी कितने की है?", { unit: "carton", productPhrase: "maggi" }],
    ["Amul butter 100 gram कितने का है", { unit: null, productPhrase: "amul butter 100 g" }],
    ["यह कितने का है?", { unit: null, productPhrase: null }],
    ["1 piece का rate बताओ", { unit: "piece", productPhrase: null }],
  ])("%s", (said, expected) => {
    expect(readPriceQuestion(said)).toEqual(expected);
  });
});

const surf: CatalogueInfo = {
  id: "s",
  label: "Surf Excel Matic Top Load 2 kg",
  mrp: 450,
  case_size: 10,
  pack_size: "2 kg",
  unit: "piece",
};
const sugar: CatalogueInfo = { id: "g", label: "Sugar", mrp: 46, case_size: null, pack_size: null, unit: "kg" };

describe("pack questions", () => {
  it.each([
    "1 carton में कितने Surf Excel Matic आते हैं?",
    "एक पेटी में कितने piece होते हैं",
    "Maggi के carton में कितने packet आते हैं?",
    "1 carton mein kitne aate hain",
  ])("%s asks what a carton holds", (said) => {
    expect(isPackQuestion(said)).toBe(true);
    expect(questionKind(said)).toBe("pack");
  });

  it.each(["Maggi 2 carton", "1 carton के कितने रुपये हैं?", "2 carton कर दो", "Amul butter कितने piece?"])(
    "%s does not",
    (said) => {
      expect(isPackQuestion(said)).toBe(false);
    },
  );

  it("names the product and the container", () => {
    expect(readPriceQuestion("1 carton में कितने Surf Excel Matic आते हैं?")).toEqual({
      unit: "carton",
      productPhrase: "surf excel matic",
    });
    expect(readPriceQuestion("एक पेटी में कितने piece होते हैं")).toEqual({ unit: "carton", productPhrase: null });
  });

  it("answers from the case size", () => {
    expect(packAnswer(surf, "carton")).toEqual({
      answer_hi: "Surf Excel Matic Top Load 2 kg: 1 carton में 10 piece",
      speech_text: "Surf Excel Matic Top Load 2 kg, 1 carton में 10 piece।",
    });
    expect(packAnswer(surf, "dozen")?.answer_hi).toBe("Surf Excel Matic Top Load 2 kg: 1 dozen में 12 piece");
    expect(packAnswer(sugar, "carton")).toBeNull();
  });
});

describe("quotableUnit", () => {
  it("treats kg in a question about a packaged product as its pack, not a unit", () => {
    expect(quotableUnit(surf, "kg", "carton")).toBe("carton");
    expect(quotableUnit(surf, "kg", null)).toBe("piece");
    expect(quotableUnit(surf, "carton", "piece")).toBe("carton");
    expect(quotableUnit(surf, null, null)).toBe("piece");
  });

  it("quotes loose goods by weight", () => {
    expect(quotableUnit(sugar, "kg", null)).toBe("kg");
    expect(quotableUnit(sugar, null, null)).toBe("kg");
  });
});

describe("priceAnswer", () => {

  it("prices one carton as the case size times MRP", () => {
    expect(priceAnswer(surf, "carton")).toEqual({
      answer_hi: "Surf Excel Matic Top Load 2 kg: 1 carton लगभग ₹4,500",
      speech_text: "Surf Excel Matic Top Load 2 kg, 1 carton लगभग 4500 रुपये।",
    });
  });

  it("prices one piece at MRP and a dozen as twelve", () => {
    expect(priceAnswer(surf, "piece")?.answer_hi).toBe("Surf Excel Matic Top Load 2 kg: 1 piece लगभग ₹450");
    expect(priceAnswer(surf, "dozen")?.answer_hi).toContain("₹5,400");
  });

  it("has no answer without a price", () => {
    expect(priceAnswer({ ...surf, mrp: null }, "carton")).toBeNull();
  });
});
