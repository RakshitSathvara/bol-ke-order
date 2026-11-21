/**
 * Cuts a transcript into product phrases for the matcher.
 * "Parle-G छोटा 2 carton, Surf Excel 1 kg 12 piece" -> ["parle-g छोटा", "surf excel 1 kg"]
 *
 * Order counts ("2 carton", "12 piece") are removed because they say how many,
 * not what. Pack sizes ("1 kg", "250 gram") are kept and written the way the
 * catalogue writes them.
 */

export const MAX_PHRASES = 12;

const SEPARATORS = /[,;.।\n]|\s(?:और|aur|and|फिर|phir|तथा|plus)\s/giu;

const COUNT_UNITS = new Set([
  "carton", "cartons", "कार्टन", "peti", "पेटी",
  "piece", "pieces", "pc", "pcs", "पीस",
  "packet", "packets", "pkt", "पैकेट",
  "box", "boxes", "dabba", "डिब्बा", "डिब्बे",
  "dozen", "darjan", "दर्जन",
]);

export const PACK_UNITS: Record<string, string> = {
  kg: "kg", kgs: "kg", kilo: "kg", kilos: "kg", किलो: "kg",
  g: "g", gm: "g", gms: "g", gram: "g", grams: "g", ग्राम: "g",
  l: "litre", ltr: "litre", litre: "litre", litres: "litre", liter: "litre", liters: "litre", लीटर: "litre",
  ml: "ml", एमएल: "ml",
};

const NUMBER_WORDS = new Set([
  "एक", "दो", "तीन", "चार", "पांच", "पाँच", "छह", "छः", "सात", "आठ", "नौ", "दस",
  "बारह", "पंद्रह", "बीस", "पच्चीस", "तीस", "चालीस", "पचास", "सौ",
]);

// Words that carry no product information.
const FILLERS = new Set([
  "hello", "hi", "haan", "हाँ", "हां", "जी", "ok", "okay", "ठीक",
  "मुझे", "हमें", "चाहिए", "चाहिये", "देना", "दे", "दो", "भेज", "लिखो", "लिख", "कर", "करो",
  "का", "की", "के", "को", "है", "हैं", "भी", "वाला", "वाली", "वाले", "में", "से", "ये", "यह", "वो", "एक",
  "नहीं", "nahin", "nahi", "खतम", "खत्म", "khatam", "order", "आज", "बस", "इतना", "ही",
  "please", "ka", "ki", "ke", "hai", "bhi", "wala",
]);

// Size words alone name no product: "बड़ा 1 carton" continues the product before it.
const SIZE_WORDS = new Set(["छोटा", "छोटी", "छोटे", "बड़ा", "बड़ी", "बड़े", "chhota", "chota", "bada", "small", "large", "big", "medium"]);

const isNumber = (token: string) => /^\d+(?:\.\d+)?$/.test(token);
// \p{M} keeps Devanagari vowel signs, which are marks and not letters.
const clean = (token: string) =>
  token.replace(/^[^\p{L}\p{M}\p{N}&]+|[^\p{L}\p{M}\p{N}&]+$/gu, "");

const isSizeOnly = (part: string) => SIZE_WORDS.has(part) || /^\d/.test(part);

function phraseFrom(segment: string, previousProduct: string): string {
  const tokens = segment.toLowerCase().split(/\s+/).map(clean).filter(Boolean);
  const kept: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const next = tokens[i + 1];
    const quantity = isNumber(token) || NUMBER_WORDS.has(token);

    if (isNumber(token) && next !== undefined && PACK_UNITS[next]) {
      kept.push(`${token} ${PACK_UNITS[next]}`); // a pack size: keep, normalised
      i++;
    } else if (quantity && next !== undefined && COUNT_UNITS.has(next)) {
      i++; // an order count: drop both words
    } else if (isNumber(token)) {
      continue; // a bare count ("Parle-G 10")
    } else if (COUNT_UNITS.has(token) || FILLERS.has(token)) {
      continue;
    } else {
      kept.push(token);
    }
  }

  if (kept.length === 0) return "";
  if (kept.every(isSizeOnly)) {
    // A size or pack on its own: borrow the product named just before, if any.
    return previousProduct ? `${previousProduct} ${kept.join(" ")}` : "";
  }
  return kept.join(" ");
}

/** The product words of a phrase, without its size or pack. */
function productOf(phrase: string): string {
  return phrase
    .split(" ")
    .filter((part, index, parts) => {
      const packUnit = index > 0 && /^\d/.test(parts[index - 1]);
      return !isSizeOnly(part) && !packUnit;
    })
    .join(" ");
}

export function splitPhrases(transcript: string): string[] {
  const phrases: string[] = [];
  let previousProduct = "";
  for (const segment of transcript.split(SEPARATORS)) {
    const phrase = phraseFrom(segment, previousProduct);
    if (phrase.length < 2) continue;
    previousProduct = productOf(phrase);
    if (!phrases.includes(phrase)) phrases.push(phrase);
    if (phrases.length === MAX_PHRASES) break;
  }
  return phrases;
}
