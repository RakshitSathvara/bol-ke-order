import type { Unit } from "@/domain/schema";
import { splitPhrases } from "@/lib/match/phrases";
import { priceOf, unitsPerOrderUnit, type CatalogueInfo } from "./compute";

/**
 * Questions the shopkeeper asks instead of ordering:
 *   "1 carton के कितने रुपये हैं?"              price
 *   "1 carton में कितने Surf Excel आते हैं?"     how many in a carton
 * Recognised and answered in code from the catalogue; no model is involved.
 */

const PRICE_WORDS =
  /(रुपये|रुपए|रूपये|रुपया|rupee|rupees|rupaye|rupay|दाम|कीमत|क़ीमत|भाव|रेट|rate|price|daam|keemat)/i;
const ASKING = /(कितन|kitn|क्या|kya|बता|bata|\?)/i;
// "X कितने का है": a price question with no price word. (\b does not work
// on Devanagari, hence the explicit lookahead.)
const HOW_MUCH_FOR = /(कितने|कितना|कितनी|kitne|kitna)\s+(का|की|के|ka|ki|ke)(?=\s|$|[?।.,!])/i;

export function isPriceQuestion(transcript: string): boolean {
  if (HOW_MUCH_FOR.test(transcript)) return true;
  return PRICE_WORDS.test(transcript) && ASKING.test(transcript);
}

const CONTAINER = /(carton|कार्टन|पेटी|peti|box|डिब्बा|डिब्बे|dabba|दर्जन|dozen|darjan)/i;
const HOW_MANY = /(कितन|kitn)/i;
// "में … आते हैं", "में … होते हैं": asking what a carton holds.
const HOLDS = /(में|mein|\bme\b)[\s\S]*(आत|होत|आएं|मिलत|aat|hot|milt|\?)|(आत|होत|मिलत)[\s\S]*(में|mein)/i;

/** "1 carton में कितने piece आते हैं?" */
export function isPackQuestion(transcript: string): boolean {
  return (
    !isPriceQuestion(transcript) &&
    CONTAINER.test(transcript) &&
    HOW_MANY.test(transcript) &&
    HOLDS.test(transcript)
  );
}

export type QuestionKind = "price" | "pack";

/** Which kind of question this is, or null if it is not one we answer. */
export function questionKind(transcript: string): QuestionKind | null {
  if (isPriceQuestion(transcript)) return "price";
  if (isPackQuestion(transcript)) return "pack";
  return null;
}

const UNIT_WORDS: Record<string, Unit> = {
  carton: "carton", cartons: "carton", कार्टन: "carton", peti: "carton", पेटी: "carton",
  piece: "piece", pieces: "piece", पीस: "piece",
  packet: "packet", packets: "packet", पैकेट: "packet",
  box: "box", boxes: "box", dabba: "box", डिब्बा: "box", डिब्बे: "box",
  dozen: "dozen", darjan: "dozen", दर्जन: "dozen",
  kg: "kg", kilo: "kg", किलो: "kg",
  litre: "litre", liter: "litre", लीटर: "litre",
};

// Words of the question itself, removed before looking for a product name.
const QUESTION_WORDS = new Set([
  "कितने", "कितना", "कितनी", "kitne", "kitna", "kitni", "क्या", "kya",
  "रुपये", "रुपए", "रूपये", "रुपया", "rupee", "rupees", "rupaye", "rupay",
  "दाम", "कीमत", "क़ीमत", "भाव", "रेट", "rate", "price", "daam", "keemat", "mrp",
  "का", "की", "के", "ka", "ki", "ke", "है", "हैं", "hai", "hain", "होगा", "होंगे", "पड़ेगा",
  "बताओ", "बताइये", "बताइए", "batao", "bataiye", "में", "mein", "one", "लगभग",
  "आते", "आता", "आती", "आएंगे", "होते", "होता", "होती", "मिलते", "मिलता", "aate", "hote", "milte",
  "पीस", "piece", "pieces", "नग",
]);

export type PriceQuestion = {
  /** The unit asked about ("1 carton के…"), or null if none was named. */
  unit: Unit | null;
  /** The product named in the question, or null ("यह कितने का है?"). */
  productPhrase: string | null;
};

export function readPriceQuestion(transcript: string): PriceQuestion {
  const tokens = transcript
    .toLowerCase()
    .replace(/[?,.।!]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const unit = tokens.map((token) => UNIT_WORDS[token]).find(Boolean) ?? null;
  const rest = tokens.filter((token) => !QUESTION_WORDS.has(token)).join(" ");
  return { unit, productPhrase: splitPhrases(rest)[0] ?? null };
}

export type PriceAnswer = { answer_hi: string; speech_text: string };

/**
 * The unit to quote for. A packaged product is not sold by weight, so "kg" or
 * "litre" in a question about it is its pack size ("Surf Excel 2 kg कितने का?"),
 * not a unit: quote one piece.
 */
export function quotableUnit(info: CatalogueInfo, asked: Unit | null, ordered: Unit | null): Unit {
  const packaged = info.pack_size != null;
  const byMeasure = (unit: Unit | null) => unit === "kg" || unit === "litre";
  if (asked && !(packaged && byMeasure(asked))) return asked;
  if (ordered && !(packaged && byMeasure(ordered))) return ordered;
  return packaged ? "piece" : (info.unit ?? "piece");
}

/** How many selling units one carton or dozen holds, as a sentence. */
export function packAnswer(info: CatalogueInfo, container: Unit | null): PriceAnswer | null {
  const each = info.unit ?? "piece";
  if (container === "dozen") {
    return {
      answer_hi: `${info.label}: 1 dozen में 12 ${each}`,
      speech_text: `${info.label}, 1 dozen में 12 ${each}।`,
    };
  }
  // A carton unless he asked about a box.
  if (container === "box" && info.unit !== "box") {
    if (!info.box_size) return null;
    return {
      answer_hi: `${info.label}: 1 box में ${info.box_size} ${each}`,
      speech_text: `${info.label}, 1 box में ${info.box_size} ${each}।`,
    };
  }
  if (info.case_size === null) return null;
  return {
    answer_hi: `${info.label}: 1 carton में ${info.case_size} ${each}`,
    speech_text: `${info.label}, 1 carton में ${info.case_size} ${each}।`,
  };
}

/** The price of one unit of a catalogue item, as a sentence. Never a guess: an unknown box or carton is said to be so. */
export function priceAnswer(info: CatalogueInfo, unit: Unit): PriceAnswer | null {
  if (info.mrp === null) return null;
  const exact = priceOf(1, unitsPerOrderUnit(unit, info), info.mrp);
  if (exact === null) {
    const text = `${info.label}: 1 ${unit} का दाम पता नहीं`;
    return { answer_hi: text, speech_text: `${info.label}, 1 ${unit} का दाम पता नहीं है।` };
  }
  const price = Math.round(exact);
  return {
    answer_hi: `${info.label}: 1 ${unit} लगभग ₹${price.toLocaleString("en-IN")}`,
    speech_text: `${info.label}, 1 ${unit} लगभग ${price} रुपये।`,
  };
}
