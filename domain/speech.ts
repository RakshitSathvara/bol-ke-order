/**
 * How the app speaks and what it listens for besides order lines.
 * Kirana-specific wording lives here, with the prompts.
 */

/** Sarvam text-to-speech model. Checked against Sarvam's API reference on 21 Nov 2026. */
export const TTS_MODEL = "bulbul:v4-flash";

/**
 * One English-Hindi voice for the whole app. Choose by ear, then change this
 * one line. Other English-Hindi personas on bulbul:v4-flash: shubh_enhi_ads
 * (the model's default), shubh_enhi_banking, ishita_enhi_customer,
 * ishita_enhi_companion, simran_enhi_customer, simran_enhi_companion,
 * shalini_enhi_customer, sunny_enhi_customer.
 */
export const TTS_SPEAKER = "shubh_enhi_companion";

/** Short text keeps speech fast; Sarvam's own limit is 2,500. */
export const MAX_SPEECH_CHARS = 500;

/** Said when the shopkeeper has finished listing: the app reads the summary back. */
const DONE_PHRASES = [
  "बस", "हो गया", "इतना ही", "और कुछ नहीं", "खत्म", "order पूरा",
  "bas", "ho gaya", "itna hi", "aur kuch nahin", "done", "that's all", "thats all",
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
const READ_WORDS = /(सुना|पढ़|पढ|\bsuna|\bpadh|\bread\b)/i;
const WHOLE_WORDS =
  /(पूरा|पूरी|पूरे|सब|सारा|सारी|सारे|\blist\b|\border\b|\bpura\b|\bpoora\b|\bpuri\b|\bsab\b|\bsara\b|\bsaara\b|\bfull\b|\bwhole\b|\beverything\b)/i;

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
];
const REFUSALS = /(नहीं|मत|रुक|nahin|nahi|mat|ruk|wait|\bno\b)/i;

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
  "ok", "okay", "yes", "please", "the", "it", "this", "my", "now",
]);
const SEND_COMMANDS = new Set([
  "send", "send कर दो", "send कर दीजिये", "send कर दीजिए", "send करो",
  "भेज दो", "भेज दीजिये", "भेज दीजिए", "भेजो", "भेज देना",
  "bhej do", "bhej dijiye", "bhejo",
]);

export function isSendPhrase(transcript: string): boolean {
  const said = normalise(transcript);
  if (said === "" || /\d/.test(said) || REFUSALS.test(said)) return false;
  const words = said.split(" ");
  if (words.length > 6) return false;
  return SEND_COMMANDS.has(words.filter((word) => !SEND_FILLER.has(word)).join(" "));
}
