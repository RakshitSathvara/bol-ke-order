/**
 * How the app speaks and what it listens for besides order lines.
 * Kirana-specific wording lives here, with the prompts.
 */

/** Sarvam text-to-speech model. Checked against Sarvam's API reference on 21 Nov 2026. */
export const TTS_MODEL = "bulbul:v4-flash";

/**
 * One English-Hindi voice for the whole app, chosen by ear on 29 Nov from
 * samples of the app's own sentences: the expressive Ishita, after
 * shubh_enhi_companion sounded robotic. Other English-Hindi personas on
 * bulbul:v4-flash: shubh_enhi_ads (the model's default), shubh_enhi_banking,
 * shubh_enhi_companion, ishita_enhi_customer, ishita_enhi_companion,
 * sanchita_enhi_companion, shalini_enhi_companion, shalini_enhi_customer,
 * simran_enhi_customer, simran_enhi_companion, simran_enhi_banking_expressive,
 * sunny_enhi_customer. Hindi personas such as kabir_hi_conversational also work.
 */
export const TTS_SPEAKER = "ishita_enhi_customer_expressive";

/** Gujarati replies: one of the Gujarati personas in Sarvam's list for this model, 9 Dec 2026. Not yet chosen by ear. */
export const TTS_SPEAKER_GU = "pooja_gu_customer";

/**
 * How lively the voice is, 0.01 to 1 (Sarvam's default 0.6): higher sounds
 * more expressive and less flat, but too high can add artefacts. 0.8 since
 * 29 Nov, by ear.
 */
export const TTS_TEMPERATURE = 0.8;

/** 24 kHz: clearer than the 22.05 kHz default, still small as mp3. */
export const TTS_SAMPLE_RATE = 24000;

/** Short text keeps speech fast; Sarvam's own limit is 2,500. */
export const MAX_SPEECH_CHARS = 500;

/**
 * Said when the shopkeeper has finished listing: the app reads the summary
 * back. Each command list here has Hindi in both scripts, English, and
 * Gujarati in both scripts, since a clip is heard in whichever language it was
 * said (Plan 03, step 5).
 */
const DONE_PHRASES = [
  "बस", "हो गया", "इतना ही", "और कुछ नहीं", "खत्म", "order पूरा",
  "bas", "ho gaya", "itna hi", "aur kuch nahin", "done", "that's all", "thats all",
  // Gujarati: "thai gayu" is "done", "etlu j" is "that's all".
  "thai gayu", "thai gyu", "etlu j", "etlu ja", "થઈ ગયું", "થઇ ગયું", "બસ", "એટલું જ",
];

const normalise = (text: string) =>
  text.toLowerCase().replace(/[.,!?।]/g, " ").replace(/\s+/g, " ").trim();

/**
 * True for a short utterance that only says "that's all". Matched in code:
 * the model never decides when an order is finished.
 */
export function isDonePhrase(transcript: string): boolean {
  const said = normalise(transcript);
  if (said === "" || said.split(" ").length > 5) return false;
  return DONE_PHRASES.some(
    (phrase) => said === phrase || said.startsWith(`${phrase} `) || said.endsWith(` ${phrase}`) || said.includes(` ${phrase} `),
  );
}

/**
 * "पूरा सुनाओ", "order पढ़ो", "sab sunao": he wants every line read aloud, not
 * only the one-sentence summary. It takes a word for reading and a word for
 * "all of it", so a product line never matches. Matched in code, like the rest.
 */
const READ_WORDS = /(सुना|पढ़|पढ|\bsuna|\bpadh|\bread\b|સંભળાવ|વાંચ|\bsambhalav|\bsambhlav|\bvanch|\bvaanch)/i;
const WHOLE_WORDS =
  /(पूरा|पूरी|पूरे|सब|सारा|सारी|सारे|\blist\b|\border\b|\bpura\b|\bpoora\b|\bpuri\b|\bsab\b|\bsara\b|\bsaara\b|\bfull\b|\bwhole\b|\beverything\b|બધું|બધો|આખો|આખું|ઓર્ડર|\bbadhu\b|\baakho\b|\baakhu\b)/i;

export function isReadAllPhrase(transcript: string): boolean {
  const said = normalise(transcript);
  if (said === "" || said.split(" ").length > 6) return false;
  return READ_WORDS.test(said) && WHOLE_WORDS.test(said);
}

/**
 * Said after the readback to close the order. Matched in code against this
 * short list; the model never decides that an order is finished.
 */
const CONFIRM_PHRASES = [
  "हाँ", "हां", "जी", "जी हाँ", "हाँ जी", "ठीक है", "कर दो", "कर दीजिये", "कर दीजिए",
  "confirm", "confirm कर दो", "भेज दो", "भेज दीजिये", "भेज दीजिए",
  "haan", "yes", "ok", "okay", "theek hai", "kar do", "bhej do",
  // Gujarati: "haa" is yes, "barabar" is right, "mokli do" is send it.
  "haa", "barabar", "mokli do", "હા", "હાં", "બરાબર", "મોકલી દો",
];
/**
 * Any hint of "no" or "wait", in Hindi, English or Gujarati ("nathi", "nahi",
 * "thobho"). Gujarati "ના" is left out: it is also "of" ("Sharma ના order").
 */
const REFUSALS = /(नहीं|मत|रुक|nahin|nahi|mat|ruk|wait|\bno\b|નથી|નહીં|નહિ|થોભ|\bnathi\b|\bthobh)/i;

/** True for a short "yes, go ahead". Any hint of "no" makes it false. */
export function isConfirmPhrase(transcript: string): boolean {
  const said = normalise(transcript);
  if (said === "" || said.split(" ").length > 4 || REFUSALS.test(said)) return false;
  return CONFIRM_PHRASES.some(
    (phrase) => said === phrase || said.startsWith(`${phrase} `) || said.endsWith(` ${phrase}`),
  );
}

/**
 * "Send", "send it", "भेज दो", "order भेज दो": the command to send the order.
 * Only the bare command counts. "Maggi 2 carton भेज दो" is how a shopkeeper
 * often words an order line, so anything with a number or a product in it is
 * not a send. Matched in code; the model never decides to send.
 */
const SEND_FILLER = new Set([
  "हाँ", "हां", "जी", "ठीक", "है", "अब", "तो", "बस", "अच्छा", "इसे", "इसको", "ये", "यह", "को", "order", "ऑर्डर",
  "ok", "okay", "yes", "please", "the", "it", "this", "my", "now", "haan", "haa", "ha", "ji", "हा",
  // A Gujarati yes, "now" and "this".
  "હા", "હાં", "હવે", "have", "આ", "aa", "ઓર્ડર",
  // Both orders: "दोनों को भेज दो", "सब भेज दो", "send all", "બંને મોકલી દો".
  "दोनों", "dono", "both", "सब", "sab", "सबको", "sabko", "सारे", "saare", "all", "બંને", "banne", "બધા", "badha",
]);
const SEND_COMMANDS = new Set([
  "send", "send कर दो", "send कर दीजिये", "send कर दीजिए", "send करो",
  "भेज दो", "भेज दीजिये", "भेज दीजिए", "भेजो", "भेज देना",
  "bhej do", "bhej dijiye", "bhejo",
  // Gujarati: "mokli do" is "send it".
  "mokli do", "mokli dyo", "mokli aapo", "moklo", "મોકલી દો", "મોકલી દ્યો", "મોકલી આપો", "મોકલો",
]);

/**
 * "order कर दो", "order bharo", "order place karo": placing the order. These
 * verbs count only next to the word "order", since "कर दो" alone also ends an
 * order line ("Parle-G 3 कर दो").
 */
const ORDER_WORDS = new Set(["order", "ऑर्डर", "आर्डर", "ઓર્ડર"]);
const ORDER_VERBS = new Set([
  "कर दो", "करो", "कर दीजिये", "कर दीजिए", "भरो", "भर दो", "लगा दो", "लगाओ", "दे दो", "place करो", "place कर दो",
  "kar do", "karo", "kar dijiye", "bharo", "bhar do", "laga do", "lagao", "de do", "place karo", "place kar do", "place",
  // Gujarati: "kari do" is "do it", "aapi do" is "give it".
  "kari do", "aapi do", "કરી દો", "કરો", "આપી દો",
]);

export function isSendPhrase(transcript: string): boolean {
  const said = normalise(transcript);
  if (said === "" || /\d/.test(said) || REFUSALS.test(said)) return false;
  const words = said.split(" ");
  if (words.length > 6) return false;
  const rest = words.filter((word) => !SEND_FILLER.has(word)).join(" ");
  return SEND_COMMANDS.has(rest) || (words.some((word) => ORDER_WORDS.has(word)) && ORDER_VERBS.has(rest));
}

/** Devanagari and Gujarati digits ("२ carton", "૨ carton") as ASCII ones, so every check sees one kind of number. */
export function asciiDigits(text: string): string {
  return text.replace(/[\u0966-\u096F\u0AE6-\u0AEF]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code >= 0x0ae6 ? code - 0x0ae6 : code - 0x0966);
  });
}

// --- Distributors, by voice -------------------------------------------------

/** A distributor as these phrases need it. */
export type NamedDistributor = { id: string; name: string };

/**
 * How the words of a distributor's name come back from speech-to-text: as
 * written, and in Devanagari for the common ones. Any other word is matched
 * as written.
 */
const NAME_FORMS: Record<string, string[]> = {
  sharma: ["sharma", "शर्मा", "શર્મા"],
  gupta: ["gupta", "गुप्ता", "ગુપ્તા"],
  traders: ["traders", "trader", "ट्रेडर्स", "ट्रेडर", "ટ્રેડર્સ"],
  agency: ["agency", "एजेंसी", "એજન્સી"],
};

function nameForms(name: string): Set<string> {
  return new Set(
    name
      .toLowerCase()
      .split(/\s+/)
      .filter((word) => word.length > 2)
      .flatMap((word) => NAME_FORMS[word] ?? [word]),
  );
}

/** The one distributor the words name, or null when they name none or several. */
export function distributorNamed<T extends NamedDistributor>(
  transcript: string,
  distributors: T[],
): T | null {
  const words = new Set(normalise(transcript).split(" "));
  const named = distributors.filter((distributor) =>
    [...nameForms(distributor.name)].some((form) => words.has(form)),
  );
  return named.length === 1 ? named[0] : null;
}

const ONLY_WORDS = new Set(["sirf", "सिर्फ", "केवल", "keval", "only", "bas", "बस", "fakt", "ફક્ત", "બસ"]);
const TO_WORDS = new Set([
  "ko", "को", "ke", "के", "liye", "लिए", "wale", "वाले", "ka", "का", "to",
  // Gujarati: "Sharma ne mokli do", "Sharma mate".
  "ne", "ને", "mate", "માટે",
]);

/**
 * "सिर्फ Sharma को भेज दो", "sirf Sharma ko bhej do", "only Sharma, send it":
 * send one distributor's order and keep the rest on the draft. Returns that
 * distributor, or null when the words are not such a command.
 */
export function sendTargetOf<T extends NamedDistributor>(
  transcript: string,
  distributors: T[],
): T | null {
  const said = normalise(transcript);
  if (said === "" || /\d/.test(said) || REFUSALS.test(said)) return null;
  const target = distributorNamed(said, distributors);
  if (!target) return null;
  const forms = nameForms(target.name);
  const rest = said
    .split(" ")
    .filter((word) => !forms.has(word) && !ONLY_WORDS.has(word) && !TO_WORDS.has(word))
    .join(" ");
  return isSendPhrase(rest) ? target : null;
}

// Gujarati: "Maggi Gupta pasethi mangavo", "Maggi Gupta thi mangavo".
const FROM_WORDS = new Set(["se", "से", "from", "thi", "થી", "pase", "પાસે", "pasethi", "પાસેથી"]);
const ORDER_VERB = /^(मंग|मँग|mang|le$|ले$|lo$|लो$|order|ऑर्डर|મંગ|ઓર્ડર|લો$)/;
const MOVE_FILLER = new Set([
  "ab", "अब", "ye", "yeh", "ये", "यह", "wala", "वाला", "wali", "वाली", "bhi", "भी",
  "have", "હવે", "aa", "આ", "valu", "વાળું", "vala", "વાળા", "pan", "પણ",
]);

export type MoveCommand<T extends NamedDistributor> = {
  distributor: T;
  /** The words before the distributor's name: which product to move. May be empty. */
  productWords: string[];
};

/**
 * "Maggi Gupta से मंगाओ", "Maggi Gupta se mangao", "Maggi Gupta Agency se le lo":
 * move a line to the other distributor. Only a short command with no number
 * counts, so "Maggi 2 carton Gupta se" stays an order line.
 */
export function moveCommandOf<T extends NamedDistributor>(
  transcript: string,
  distributors: T[],
): MoveCommand<T> | null {
  const words = normalise(transcript).split(" ").filter(Boolean);
  if (words.length === 0 || words.length > 10 || /\d/.test(words.join(" "))) return null;
  for (const distributor of distributors) {
    const forms = nameForms(distributor.name);
    const at = words.findIndex((word) => forms.has(word));
    if (at === -1) continue;
    let next = at + 1;
    while (next < words.length && forms.has(words[next])) next++; // "Gupta Agency se"
    if (!FROM_WORDS.has(words[next] ?? "")) continue;
    if (!words.slice(next + 1).some((word) => ORDER_VERB.test(word))) continue;
    return {
      distributor,
      productWords: words.slice(0, at).filter((word) => !MOVE_FILLER.has(word)),
    };
  }
  return null;
}

const REMOVE_PHRASES = new Set([
  "हटा दो", "हटाओ", "हटा दीजिये", "हटा दीजिए", "हटा दें", "रहने दो", "नहीं चाहिए", "मत मंगाओ",
  "hata do", "hatao", "hata dijiye", "hata dein", "rehne do", "nahi chahiye", "nahin chahiye", "mat mangao",
  "remove", "remove karo", "remove kar do", "cancel", "cancel karo",
  // Gujarati: "kadhi nakho" is "take it out", "nathi joitu" is "don't want it".
  "kadhi nakho", "kaadhi nakho", "rehva do", "nathi joitu", "nathi joiye",
  "કાઢી નાખો", "કાઢી નાંખો", "રહેવા દો", "નથી જોઈતું", "નથી જોઇતું", "નથી જોઈએ", "કેન્સલ કરો",
]);

/** "हटा दो" said as the answer to a question about a line: take that line off. */
export function isRemovePhrase(transcript: string): boolean {
  return REMOVE_PHRASES.has(normalise(transcript));
}

// "बाद में", "pending में रख दो": keep it until an agency has it.
const PENDING_WORDS = /(बाद|पेंडिंग|इंतज़ार|इंतजार|પછી|પેન્ડિંગ|\bpending\b|\bbaad\b|\blater\b|\bpachhi\b|\bpachi\b)/i;

/** Said as the answer to "another agency, later, or take it off?": keep it on pending orders. */
export function isPendingPhrase(transcript: string): boolean {
  return PENDING_WORDS.test(normalise(transcript));
}

/**
 * Units as words for the voice, which reads "70 g" as "70 G": "70 ग्राम",
 * "1 किलो", "500 एमएल", "1 लीटर". The "G" of a name such as Parle-G stays.
 */
export function spokenUnits(text: string): string {
  return text
    .replace(/(\d)\s*(?:kgs?|kilos?)(?![a-z])/gi, "$1 किलो")
    .replace(/(\d)\s*(?:g|gm|gms|grams?)(?![a-z])/gi, "$1 ग्राम")
    .replace(/(\d)\s*ml(?![a-z])/gi, "$1 एमएल")
    .replace(/(\d)\s*(?:l|ltr|litres?|liters?)(?![a-z])/gi, "$1 लीटर");
}

/**
 * A reply as its sentences. The speech player fetches them all at once and
 * plays them in turn, so the first short one ("ठीक है।") starts in about a
 * second while the longer ones are still being made. It splits only where a
 * sentence ends before a space, so "1.5 litre" stays whole.
 */
export function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[।?!.])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

const UNDO_PHRASES = new Set([
  "वापस", "वापस करो", "वापस कर दो", "पहले जैसा", "पहले जैसा करो",
  "wapas", "wapis", "vapas", "wapas karo", "wapas kar do", "pehle jaisa", "undo",
  // Gujarati: "paachhu karo" is "put it back", "pehla jevu" is "as before".
  "pachhu", "paachhu", "pachu", "pachhu karo", "paachhu karo", "pachu karo", "pehla jevu", "pehla jevu karo",
  "પાછું", "પાછું કરો", "પહેલા જેવું", "પહેલાં જેવું", "પહેલા જેવું કરો",
]);

/** "वापस", "wapas", "undo": put the order back as it was before the last change. */
export function isUndoPhrase(transcript: string): boolean {
  return UNDO_PHRASES.has(normalise(transcript));
}
