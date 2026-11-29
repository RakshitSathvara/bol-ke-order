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

/** A pack size in one base unit: grams or millilitres. */
export type Pack = { amount: number; base: "g" | "ml" };

const PACK_BASE: Record<string, { base: Pack["base"]; factor: number }> = {
  kg: { base: "g", factor: 1000 },
  g: { base: "g", factor: 1 },
  litre: { base: "ml", factor: 1000 },
  ml: { base: "ml", factor: 1 },
};

function packTokens(text: string): string[] {
  return (
    text
      .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966))
      .toLowerCase()
      // "1kg" and "500ml" are one word as heard; split the number from the unit.
      .replace(/(\d)(?=[a-zऀ-ॿ])/g, "$1 ")
      .split(/[\s,।]+/)
      .map((token) => token.replace(/\.$/, ""))
      .filter(Boolean)
  );
}

const isNumberToken = (token: string) => /^\d+(?:\.\d+)?$/.test(token);

/** The pack at tokens[i], if a number and a pack unit start there. */
function packAt(tokens: string[], i: number): Pack | null {
  if (!isNumberToken(tokens[i])) return null;
  const unit = PACK_UNITS[tokens[i + 1]];
  const base = unit ? PACK_BASE[unit] : undefined;
  return base ? { amount: Number(tokens[i]) * base.factor, base: base.base } : null;
}

/**
 * The pack size in words: "1 kg", "70 ग्राम", "500ml", "१ किलो". Null when they
 * name none. Used to answer "कौन सा pack?" and to read a catalogue row's pack.
 */
export function packOf(text: string): Pack | null {
  const tokens = packTokens(text);
  for (let i = 0; i < tokens.length - 1; i++) {
    const pack = packAt(tokens, i);
    if (pack) return pack;
  }
  return null;
}

const COUNT_WORDS: Record<string, number> = {
  एक: 1, ek: 1, one: 1, दो: 2, do: 2, two: 2, तीन: 3, teen: 3, three: 3,
  चार: 4, char: 4, four: 4, पांच: 5, पाँच: 5, panch: 5, five: 5,
};
// "दे दो", "भेज दो": here "दो" is "give", not two.
const VERBS_BEFORE_DO = new Set(["दे", "de", "कर", "kar", "भेज", "bhej", "हटा", "hata", "लगा", "laga"]);

/**
 * Every pack an answer names, with how many of it when that is said, so one
 * line can become one line per pack:
 * "एक 70 ग्राम वाला और एक 280 ग्राम वाला" -> [{ count: 1, 70 g }, { count: 1, 280 g }].
 */
export function packsIn(text: string): { count: number | null; pack: Pack }[] {
  const found: { count: number | null; pack: Pack }[] = [];
  for (const segment of text.split(/[,;।]|\s(?:और|aur|and|plus|\+)\s/i)) {
    const tokens = packTokens(segment);
    let pack: Pack | null = null;
    let count: number | null = null;
    for (let i = 0; i < tokens.length; i++) {
      const here = packAt(tokens, i);
      if (here) {
        pack ??= here;
        i++; // the unit
        continue;
      }
      const token = tokens[i];
      const isVerb = (token === "दो" || token === "do") && (i === tokens.length - 1 || VERBS_BEFORE_DO.has(tokens[i - 1]));
      if (count === null && !isVerb) {
        if (/^\d+$/.test(token)) count = Number(token);
        else if (token in COUNT_WORDS) count = COUNT_WORDS[token];
      }
    }
    if (pack) found.push({ count, pack });
  }
  return found;
}

/** { amount: 1000, base: "g" } -> "1 kg"; { amount: 70, base: "g" } -> "70 g". */
export function packLabel(pack: Pack): string {
  if (pack.amount >= 1000) return `${pack.amount / 1000} ${pack.base === "g" ? "kg" : "litre"}`;
  return `${pack.amount} ${pack.base}`;
}

export function samePack(a: Pack | null, b: Pack | null): boolean {
  return !!a && !!b && a.base === b.base && Math.abs(a.amount - b.amount) < 0.001;
}
