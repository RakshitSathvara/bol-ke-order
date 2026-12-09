import type { ParseFailure } from "@/lib/client/parseUtterance";
import type { SendFailure } from "@/lib/client/sendUtterance";
import type { RecorderError } from "@/lib/client/utteranceRecorder";

/**
 * The order page's fixed text, written in English and looked up through t()
 * for Hinglish and Gujarati (lib/i18n/dictionary.ts). It lives here so the
 * test can check that every string has both.
 */

/** What can be said, as it is said. Shown in Latin letters and never translated. Any other words with the same meaning work too. */
export const EXAMPLES = [
  { say: "Parle-G छोटा 2 carton", does: "Adds to the order" },
  { say: "Maggi 5 नहीं 8 carton", does: "A correction" },
  { say: "1 carton के कितने रुपये?", does: "Ask a price" },
  { say: "Maggi हटा दो", does: "Removes a line" },
  { say: "Maggi Gupta से मंगाओ", does: "Order it from the other distributor" },
  { say: "वापस", does: "Undo the last change" },
  { say: "पूरा सुनाओ", does: "Hear every item" },
  { say: "बस", does: "Hear the whole order" },
  { say: "भेज दो", does: "Send to the distributors" },
  { say: "सिर्फ Sharma को भेज दो", does: "Send to one distributor" },
  { say: "ग्राहक आया है, 2 किलो चीनी और एक नमक", does: "Starts a customer's bill" },
  { say: "आज क्या क्या है?", does: "Today's reminders" },
  { say: "क्या मंगवाना चाहिए?", does: "Opens the monthly draft" },
  { say: "दुकान बंद कर रहा हूँ, हिसाब बताओ", does: "The day's accounts" },
] as const;

/** What went wrong, or what to do next, in one line under the mic. */
export const NOTICE = {
  noMicSupport: "This browser has no mic. Open the page in Chrome.",
  micDenied: "The mic was not allowed. Allow it in the site settings.",
  noMic: "No mic was found.",
  failed: "Something went wrong. Try again.",
  empty: "The order is empty.",
  answerFirst: "Answer the question first.",
  noSummary: "The summary could not be made.",
  notSent: "The order could not be sent.",
  speechOff: "Voice is off on this server: the speech key is not set.",
  sayAgain: "Say it again.",
  whichItem: "Which item? Say it with its name.",
  nothingToUndo: "Nothing to undo.",
  whichProduct: "Which item do you mean? Say its name.",
  noAnswer: "No answer was found.",
  answerNotSaved: "The answer was not saved.",
  orderNotSaved: "The order was not saved.",
  parsingOff: "The service that understands orders is not connected.",
  notUnderstood: "Didn't understand. Say it again.",
  notAnOrder: "Didn't understand. Say the item and how much.",
  answerNotEnough: "That answer was not enough. Say it again.",
  offline: "No internet connection.",
  pendingNotSaved: "The item could not be kept on pending orders.",
  speechKeyRejected: "The speech key (SARVAM_API_KEY) was not accepted. Voice is off.",
  speechNoCredit: "The speech key (SARVAM_API_KEY) has no credit left. Voice is off.",
  parsingKeyRejected: "The Claude key (ANTHROPIC_API_KEY) was not accepted. Spoken orders can't be understood.",
  parsingNoCredit: "The Claude key (ANTHROPIC_API_KEY) has no credit left. Spoken orders can't be understood.",
} as const;

export const RECORDER_NOTICE: Record<RecorderError, string> = {
  unsupported: NOTICE.noMicSupport,
  permission_denied: NOTICE.micDenied,
  no_microphone: NOTICE.noMic,
};

/** A clip that was not heard: which key is missing or refused, or no internet. */
export const SPEECH_NOTICE: Record<SendFailure, string> = {
  not_configured: NOTICE.speechOff,
  key_rejected: NOTICE.speechKeyRejected,
  no_credit: NOTICE.speechNoCredit,
  offline: NOTICE.offline,
  unauthorized: NOTICE.sayAgain,
  failed: NOTICE.sayAgain,
};

/** Words that did not become order lines: which key is missing or refused, or no internet. */
export const PARSE_NOTICE: Record<ParseFailure, string> = {
  not_configured: NOTICE.parsingOff,
  key_rejected: NOTICE.parsingKeyRejected,
  no_credit: NOTICE.parsingNoCredit,
  offline: NOTICE.offline,
  unauthorized: NOTICE.notUnderstood,
  failed: NOTICE.notUnderstood,
};

/**
 * Counted text: English says "1 item" but "2 items", so each count has a key
 * for one and a key for more. Hinglish and Gujarati say "item" for both.
 */
export const COUNTED = {
  items: { one: "{n} item", many: "{n} items" },
  itemsValue: { one: "{n} item · about {amount}", many: "{n} items · about {amount}" },
  added: { one: "{n} item added", many: "{n} items added" },
  asked: { one: "{n} question to answer", many: "{n} questions to answer" },
  open: { one: "{n} question open", many: "{n} questions open" },
  left: { one: "{n} item is still on the order", many: "{n} items are still on the order" },
  readOut: { one: "Read out the whole order · {n} item", many: "Read out the whole order · {n} items" },
  // Items left off because no distributor can supply them now; {name} lists them.
  notAvailable: { one: "{name} is not available. Kept on pending orders.", many: "{name} are not available. Kept on pending orders." },
} as const;

export const counted = (n: number, key: keyof typeof COUNTED): string =>
  n === 1 ? COUNTED[key].one : COUNTED[key].many;

/** What the app is doing, under the mic. */
export const STATUS = {
  speaking: "Speaking",
  understanding: "Understanding…",
  listening: "Listening…",
  idle: "Press the mic and speak",
} as const;
