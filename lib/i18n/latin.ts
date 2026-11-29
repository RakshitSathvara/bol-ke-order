/**
 * Hindi in Latin letters, for the screen (Plan 03, decision 3).
 *
 * The app hears and speaks Hindi, so transcripts, questions and the readback
 * arrive in Devanagari. The screen shows them the way a shopkeeper types
 * Hindi on WhatsApp: "Maggi kisse mangayein", "bhej do". Text already in
 * Latin letters passes through unchanged.
 *
 * Common words come from a list, so the app's own sentences read naturally.
 * Any other word is spelled letter by letter, dropping the "a" that Hindi
 * leaves silent: "कितने" is "kitne", not "kitane".
 */

const WORDS: Record<string, string> = {
  // The app's own sentences
  किससे: "kisse", मंगाएं: "mangayein", मंगाएँ: "mangayein", मँगाएं: "mangayein", मंगाओ: "mangao",
  भेज: "bhej", भेजो: "bhejo", दूं: "doon", दूँ: "doon", बोलिये: "boliye", बोलिए: "boliye",
  कुल: "kul", लगभग: "lagbhag", रुपये: "rupaye", रुपए: "rupaye", रुपया: "rupaya",
  नहीं: "nahin", नही: "nahin", है: "hai", हैं: "hain", हाँ: "haan", हां: "haan", जी: "ji",
  दिया: "diya", दिए: "diye", दिये: "diye", दीं: "deen", दोनों: "dono", सब: "sab",
  सिर्फ: "sirf", "सिर्फ़": "sirf", केवल: "keval", वापस: "wapas", पहले: "pehle",
  कितने: "kitne", कितना: "kitna", कितनी: "kitni", चाहिए: "chahiye", चाहिये: "chahiye",
  यह: "yeh", ये: "ye", वह: "woh", वो: "woh", और: "aur", या: "ya", में: "mein", मैं: "main",
  पूरा: "poora", सुनाओ: "sunao", बस: "bas", हो: "ho", गया: "gaya", गई: "gayi",
  वाला: "wala", वाले: "wale", वाली: "wali", क्या: "kya", कौन: "kaun", कहाँ: "kahan",
  ज़्यादा: "zyada", ज्यादा: "zyada", थोड़ा: "thoda", छोटा: "chhota", छोटे: "chhote", बड़ा: "bada", बड़े: "bade",
  अब: "ab", भी: "bhi", अभी: "abhi", दें: "dein", किसी: "kisi", ठीक: "theek", लो: "lo", ले: "le", कर: "kar", करो: "karo",
  // Trade words Hindi borrows, spelled the way the shop writes them
  कार्टन: "carton", पैकेट: "packet", पीस: "piece", किलो: "kilo", ग्राम: "gram", लीटर: "litre",
  दर्जन: "darjan", ऑर्डर: "order", आर्डर: "order", आइटम: "item",
  // Names heard often
  मैगी: "Maggi", पारले: "Parle", सर्फ: "Surf", "सर्फ़": "Surf", अमूल: "Amul", टाटा: "Tata",
  शर्मा: "Sharma", गुप्ता: "Gupta", ट्रेडर्स: "Traders", एजेंसी: "Agency",
};
const KNOWN = new Map(Object.entries(WORDS).map(([word, latin]) => [word.normalize("NFC"), latin]));

const VOWELS: Record<string, string> = {
  अ: "a", आ: "aa", इ: "i", ई: "ee", उ: "u", ऊ: "oo", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o", ऍ: "e",
};
const SIGNS: Record<string, string> = {
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e",
};
const CONSONANTS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", व: "v", श: "sh", ष: "sh", स: "s", ह: "h", ळ: "l",
};
/** A consonant with a dot under it: ज़ is z, फ़ is f, ड़ reads as d. */
const DOTTED: Record<string, string> = { क: "q", ख: "kh", ग: "g", ज: "z", फ: "f", ड: "d", ढ: "dh" };
const NUKTA = "़";
const VIRAMA = "्";
const NASAL = new Set(["ँ", "ं"]);
const VISARGA = "ः";

type Unit = {
  consonant: string;
  /** null once the vowel is silent or cut by a virama. */
  vowel: string | null;
  /** The "a" every consonant carries until something replaces it. */
  inherent: boolean;
  /** From "ा" or "आ": written "aa" in a one-syllable word ("daam", "baat"). */
  long: boolean;
  nasal: boolean;
  visarga: boolean;
};

function units(word: string): Unit[] {
  const chars = [...word];
  const out: Unit[] = [];
  const unit = (consonant: string, vowel: string | null, inherent: boolean, long = false): Unit => ({
    consonant, vowel, inherent, long, nasal: false, visarga: false,
  });
  for (let i = 0; i < chars.length; i++) {
    const char = chars[i];
    if (char in CONSONANTS) {
      let latin = CONSONANTS[char];
      if (chars[i + 1] === NUKTA) {
        latin = DOTTED[char] ?? latin;
        i++;
      }
      const next = chars[i + 1];
      if (next === VIRAMA) {
        out.push(unit(latin, null, false));
        i++;
      } else if (next !== undefined && next in SIGNS) {
        out.push(unit(latin, SIGNS[next], false, next === "ा"));
        i++;
      } else out.push(unit(latin, "a", true));
    } else if (char in VOWELS) {
      const previous = out[out.length - 1];
      let vowel = VOWELS[char];
      if (previous?.vowel) {
        // After another vowel: "हुई" is "hui", "गई" is "gai".
        if (char === "ई") vowel = "i";
        if (char === "ऊ") vowel = "u";
        // A glide between vowels: "दिए" is "diye", "जाए" is "jaye".
        if ((char === "ए" || char === "ऐ") && !/u$/.test(previous.vowel)) vowel = `y${vowel}`;
      }
      out.push(unit("", vowel, false, char === "आ"));
    } else if (NASAL.has(char)) {
      const previous = out[out.length - 1];
      if (previous) previous.nasal = true;
    } else if (char === VISARGA) {
      const previous = out[out.length - 1];
      if (previous) previous.visarga = true;
    }
  }
  return out;
}

/** Hindi leaves some "a"s silent: at the end of a word, and between two syllables (V C a C V). */
function dropSilentA(word: Unit[]): void {
  const last = word[word.length - 1];
  const beforeLast = word[word.length - 2];
  // "भेज" is "bhej"; after two consonants the "a" stays ("मित्र", "mitra").
  if (beforeLast && last.inherent && !last.nasal && beforeLast.vowel !== null) last.vowel = null;
  // Right to left, so a dropped "a" is never followed by a second one.
  for (let i = word.length - 2; i >= 1; i--) {
    const current = word[i];
    if (!current.inherent || current.nasal || current.vowel === null) continue;
    const previous = word[i - 1];
    const next = word[i + 1];
    if (previous.vowel !== null && next.consonant !== "" && next.vowel !== null) current.vowel = null;
  }
}

function spell(word: string): string {
  const known = KNOWN.get(word);
  if (known) return known;
  const parts = units(word);
  if (parts.length === 0) return "";
  dropSilentA(parts);
  const voiced = parts.filter((part) => part.vowel !== null);
  // One syllable closed by a consonant: "दाम" is "daam", "बात" is "baat".
  if (voiced.length === 1 && voiced[0].long && parts[parts.length - 1] !== voiced[0]) voiced[0].vowel = "aa";
  return parts
    .map((part, index) => {
      // "जवाब" is "jawab" and "वाला" is "wala"; व before other vowels stays "v".
      const consonant = part.consonant === "v" && part.vowel?.startsWith("a") ? "w" : part.consonant;
      const next = parts[index + 1]?.consonant ?? "";
      return (
        consonant +
        (part.vowel ?? "") +
        (part.nasal ? (/^(p|b|m)/.test(next) ? "m" : "n") : "") +
        (part.visarga ? "h" : "")
      );
    })
    .join("");
}

/** A capital at the start, and after the end of each sentence. */
function capitalise(text: string): string {
  return text.replace(/(^|[.?!]\s+["“‘(]?)([a-z])/g, (_, lead: string, letter: string) => lead + letter.toUpperCase());
}

/** Devanagari letters and signs; digits and the danda are handled on their own. */
const DEVANAGARI_WORD = /[ऀ-ॣॱ-ॿ]+/g;

/** "Maggi किससे मंगाएं?" -> "Maggi kisse mangayein?". Text with no Devanagari comes back as it was. */
export function toLatin(text: string): string {
  if (!/[ऀ-ॿ]/.test(text)) return text;
  const latin = text
    .normalize("NFC")
    .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966))
    .replace(/\s*[।॥]/g, ".")
    .replace(DEVANAGARI_WORD, spell);
  return capitalise(latin);
}
