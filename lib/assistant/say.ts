import type { SpokenLanguage } from "@/lib/stt/language";

/**
 * What the helpers say, in the language they were spoken to in. Fixed
 * sentences filled with numbers the code looked up: the model writes none of
 * these, so it cannot invent a price or a count.
 */

export type SayLang = "hi" | "gu" | "en";

export const VOICE: Record<SayLang, SpokenLanguage> = { hi: "hi-IN", gu: "gu-IN", en: "en-IN" };

const SENTENCES = {
  // Helping hand
  bill_started: { hi: "ठीक है, ग्राहक का सामान बोलिये।", gu: "બરાબર, ગ્રાહકનો સામાન બોલો.", en: "Okay, tell me what the customer wants." },
  bill_empty: { hi: "बिल अभी खाली है।", gu: "બિલ હજુ ખાલી છે.", en: "The bill is empty." },
  no_bill: { hi: "अभी कोई बिल खुला नहीं है।", gu: "અત્યારે કોઈ બિલ ખુલ્લું નથી.", en: "No bill is open." },
  available: { hi: "{items} है।", gu: "{items} છે.", en: "{items}: available." },
  less: { hi: "{item} सिर्फ {n} {unit} है।", gu: "{item} ફક્ત {n} {unit} છે.", en: "Only {n} {unit} of {item}." },
  finished: { hi: "{item} खत्म है।", gu: "{item} ખલાસ છે.", en: "{item} is finished." },
  similar: { hi: "उसकी जगह {item} है, {price}।", gu: "તેની જગ્યાએ {item} છે, {price}.", en: "There is {item} instead, {price}." },
  similar_no_price: { hi: "उसकी जगह {item} है।", gu: "તેની જગ્યાએ {item} છે.", en: "There is {item} instead." },
  not_kept: { hi: "{item} दुकान के stock में नहीं है।", gu: "{item} દુકાનના સ્ટોકમાં નથી.", en: "{item} is not in your shop's stock." },
  no_price: { hi: "{item} का दाम नहीं पता। दाम बताइये।", gu: "{item} નો ભાવ ખબર નથી. ભાવ કહો.", en: "The price of {item} is not set. Tell me the price." },
  total: { hi: "कुल {amount}।", gu: "કુલ {amount}.", en: "Total {amount}." },
  cash_or_online: { hi: "Cash या online?", gu: "રોકડા કે ઓનલાઈન?", en: "Cash or online?" },
  confirm_close: { hi: "{amount}, {method}। बिल पूरा कर दूं?", gu: "{amount}, {method}. બિલ પૂરું કરું?", en: "{amount}, {method}. Shall I close the bill?" },
  total_changed: { hi: "दाम या stock बदल गया है।", gu: "ભાવ કે સ્ટોક બદલાયો છે.", en: "A price or the stock has changed." },
  bill_closed: { hi: "बिल पूरा हुआ। {amount}, {method}।", gu: "બિલ પૂરું થયું. {amount}, {method}.", en: "Bill done. {amount}, {method}." },
  confirm_cancel: { hi: "यह बिल हटा दूं?", gu: "આ બિલ કાઢી નાખું?", en: "Shall I cancel this bill?" },
  bill_cancelled: { hi: "बिल हटा दिया।", gu: "બિલ કાઢી નાખ્યું.", en: "The bill is cancelled." },
  // Stock
  in_stock: { hi: "{item} {n} {unit} है।", gu: "{item} {n} {unit} છે.", en: "{n} {unit} of {item}." },
  sells_at: { hi: "दाम {price}।", gu: "ભાવ {price}.", en: "It sells at {price}." },
  not_counted: { hi: "{item} की गिनती अभी नहीं हुई है।", gu: "{item} ની ગણતરી હજુ થઈ નથી.", en: "{item} has not been counted yet." },
  low_items: { hi: "ये कम हैं: {items}।", gu: "આ ઓછાં છે: {items}.", en: "Running low: {items}." },
  nothing_low: { hi: "कुछ भी कम नहीं है।", gu: "કંઈ ઓછું નથી.", en: "Nothing is running low." },
  counted: { hi: "{item}, {n} {unit} लिख लिया।", gu: "{item}, {n} {unit} લખી લીધું.", en: "{item}: {n} {unit}, noted." },
  how_many: { hi: "{item} कितने?", gu: "{item} કેટલા?", en: "How many of {item}?" },
  which_item: { hi: "कौन सा item? नाम बताइये।", gu: "કઈ વસ્તુ? નામ કહો.", en: "Which item? Say its name." },
  which_of: { hi: "कौन सा: {items}?", gu: "કયું: {items}?", en: "Which one: {items}?" },
  unknown_size: { hi: "{item} के डिब्बे में कितने आते हैं, यह नहीं पता। गिनती {unit} में बताइये।", gu: "{item} ના બોક્સમાં કેટલા આવે તે ખબર નથી. {unit} માં કહો.", en: "I don't know how many are in a box of {item}. Say it in {unit}." },
  why_removed: { hi: "क्यों हटाना है: expired, टूटा, या खो गया?", gu: "કેમ કાઢવું છે: એક્સપાયર, તૂટેલું, કે ખોવાયું?", en: "Why: expired, damaged or lost?" },
  confirm_remove: { hi: "{items}, {reason}। Stock से हटा दूं?", gu: "{items}, {reason}. સ્ટોકમાંથી કાઢું?", en: "{items}, {reason}. Shall I take it off the stock?" },
  removed: { hi: "Stock से हटा दिया।", gu: "સ્ટોકમાંથી કાઢી નાખ્યું.", en: "Taken off the stock." },
  not_enough: { hi: "{item} stock में इतने नहीं हैं। एक बार गिन लीजिये।", gu: "{item} સ્ટોકમાં એટલા નથી. એક વાર ગણી લો.", en: "There are not that many of {item}. Please count them." },
  price_set: { hi: "{item} का दाम अब {price}।", gu: "{item} નો ભાવ હવે {price}.", en: "{item} now sells at {price}." },
  what_price: { hi: "{item} का दाम क्या रखूं?", gu: "{item} નો ભાવ શું રાખું?", en: "What price for {item}?" },
  // Accountant
  accounts_sales: { hi: "{day} की बिक्री {total}। Cash {cash}, online {online}।", gu: "{day} નું વેચાણ {total}. રોકડા {cash}, ઓનલાઈન {online}.", en: "Sales for {day}: {total}. Cash {cash}, online {online}." },
  accounts_cost: { hi: "माल की लागत {cost}।", gu: "માલની પડતર {cost}.", en: "The goods cost {cost}." },
  accounts_profit: { hi: "नुकसान से पहले मुनाफा {profit}। Cash {cash}, online {online}।", gu: "નુકસાન પહેલાં નફો {profit}. રોકડા {cash}, ઓનલાઈન {online}.", en: "Profit before losses {profit}. Cash {cash}, online {online}." },
  accounts_day: { hi: "खराब माल का नुकसान {loss}। दिन का मुनाफा {day_profit}।", gu: "ખરાબ માલનું નુકસાન {loss}. દિવસનો નફો {day_profit}.", en: "Loss from spoiled goods {loss}. The day's profit is {day_profit}." },
  accounts_paid: { hi: "Agency को {amount} दिए, यह नुकसान नहीं है।", gu: "એજન્સીને {amount} આપ્યા, એ નુકસાન નથી.", en: "Paid to agencies {amount}, which is not a loss." },
  accounts_note: { hi: "किराया, बिजली और तनख्वाह इसमें नहीं है।", gu: "ભાડું, વીજળી અને પગાર આમાં નથી.", en: "Rent, electricity and salaries are not included." },
  accounts_none: { hi: "{day} कोई बिक्री नहीं लिखी है।", gu: "{day} કોઈ વેચાણ લખ્યું નથી.", en: "No sales are recorded for {day}." },
  losses_line: { hi: "{item}, {n}, {reason}, {value}।", gu: "{item}, {n}, {reason}, {value}.", en: "{item}, {n}, {reason}, {value}." },
  losses_total: { hi: "{day} खराब माल का कुल नुकसान {loss}।", gu: "{day} ખરાબ માલનું કુલ નુકસાન {loss}.", en: "Goods lost on {day}: {loss} in all." },
  losses_none: { hi: "{day} कोई माल खराब नहीं हुआ।", gu: "{day} કોઈ માલ ખરાબ થયો નથી.", en: "No goods were lost on {day}." },
  // Notifier
  nothing_today: { hi: "अभी कोई याद दिलाने वाली बात नहीं है।", gu: "અત્યારે યાદ અપાવવા જેવું કંઈ નથી.", en: "There is nothing to remind you of right now." },
  late: { hi: "{agency} का order देर से है। {day} को आना था।", gu: "{agency} નો ઓર્ડર મોડો છે. {day} એ આવવાનો હતો.", en: "Your {agency} order is late. It was expected on {day}." },
  delivery: { hi: "{agency} का order आज आने वाला है।", gu: "{agency} નો ઓર્ડર આજે આવવાનો છે.", en: "Your {agency} order is expected today." },
  back: { hi: "{item} फिर से आ गया है: {offers}।", gu: "{item} ફરી આવી ગયું છે: {offers}.", en: "{item} is back in stock: {offers}." },
  low: { hi: "दुकान में कम हैं: {items}।", gu: "દુકાનમાં ઓછાં છે: {items}.", en: "Running low in the shop: {items}." },
  month: { hi: "आपका {month} का draft तैयार है।", gu: "તમારો {month} નો ડ્રાફ્ટ તૈયાર છે.", en: "Your {month} draft is ready." },
  season_up: { hi: "गर्मी आ रही है, {item} ज़्यादा बिकेगी।", gu: "ઉનાળો આવે છે, {item} વધારે વેચાશે.", en: "Summer is coming: {item} will sell more." },
  season_down: { hi: "गर्मी खत्म हो रही है, {item} कम मंगाइये।", gu: "ઉનાળો પૂરો થાય છે, {item} ઓછું મંગાવો.", en: "Summer is over: order less {item}." },
  // Manager
  no_draft: { hi: "इस महीने का draft बाकी नहीं है।", gu: "આ મહિનાનો ડ્રાફ્ટ બાકી નથી.", en: "No monthly draft is waiting." },
  suggest: { hi: "{agency} से {n} items। मुख्य: {items}।", gu: "{agency} પાસેથી {n} વસ્તુ. મુખ્ય: {items}.", en: "{n} items from {agency}. Mainly {items}." },
  check_draft: { hi: "Draft देख कर approve कर दीजिये।", gu: "ડ્રાફ્ટ જોઈને મંજૂર કરો.", en: "Check the draft and approve it." },
  pending_none: { hi: "Pending orders में कुछ नहीं है।", gu: "પેન્ડિંગ ઓર્ડરમાં કંઈ નથી.", en: "Nothing is on your pending orders." },
  pending_waiting: { hi: "अभी नहीं आए: {items}।", gu: "હજુ નથી આવ્યા: {items}.", en: "Still waiting: {items}." },
  pending_not_on: { hi: "{item} pending orders में नहीं है।", gu: "{item} પેન્ડિંગ ઓર્ડરમાં નથી.", en: "{item} is not on your pending orders." },
  // Orders, deliveries, payments
  status_none: { hi: "अभी कोई order रास्ते में नहीं है।", gu: "અત્યારે કોઈ ઓર્ડર રસ્તામાં નથી.", en: "No order is on its way." },
  status_sent: { hi: "{agency} ने अभी order मंज़ूर नहीं किया है।", gu: "{agency} એ હજુ ઓર્ડર મંજૂર કર્યો નથી.", en: "{agency} has not accepted the order yet." },
  status_accepted: { hi: "{agency} का order मंज़ूर है, {day} आएगा।", gu: "{agency} નો ઓર્ડર મંજૂર છે, {day} આવશે.", en: "{agency} accepted the order. It is expected {day}." },
  status_dispatched: { hi: "{agency} का माल निकल चुका है, {day} आएगा।", gu: "{agency} નો માલ નીકળી ગયો છે, {day} આવશે.", en: "{agency} has dispatched the order. It is expected {day}." },
  status_delivered: { hi: "{agency} का order पहुँच गया है। माल देख कर बताइये।", gu: "{agency} નો ઓર્ડર આવી ગયો છે. માલ જોઈને કહો.", en: "The {agency} order has been delivered. Check it and tell me." },
  no_delivery: { hi: "जाँचने के लिए कोई delivery नहीं है।", gu: "તપાસવા માટે કોઈ ડિલિવરી નથી.", en: "There is no delivery to check." },
  confirm_received: { hi: "{agency} का पूरा माल मिल गया, {n} items। लिख दूं?", gu: "{agency} નો બધો માલ મળી ગયો, {n} વસ્તુ. લખી દઉં?", en: "Everything from {agency} arrived, {n} items. Shall I note it?" },
  received: { hi: "लिख लिया। Stock में जोड़ दिया।", gu: "લખી લીધું. સ્ટોકમાં ઉમેરી દીધું.", en: "Noted, and added to your stock." },
  received_problem: { hi: "कितना सही मिला और क्या दिक्कत है, यहाँ भर दीजिये।", gu: "કેટલું બરાબર મળ્યું અને શું તકલીફ છે, અહીં ભરો.", en: "Fill in here how much arrived good and what was wrong." },
  which_agency: { hi: "कौन सी agency: {items}?", gu: "કઈ એજન્સી: {items}?", en: "Which agency: {items}?" },
  how_much: { hi: "कितने रुपये दिए?", gu: "કેટલા રૂપિયા આપ્યા?", en: "How much did you pay?" },
  confirm_payment: { hi: "{agency} को {amount}, {method}। लिख दूं?", gu: "{agency} ને {amount}, {method}. લખી દઉં?", en: "{amount} to {agency}, {method}. Shall I record it?" },
  payment_saved: { hi: "लिख लिया। {agency} के हाँ करने पर बाकी कम होगा।", gu: "લખી લીધું. {agency} હા કહે પછી બાકી ઘટશે.", en: "Recorded. The balance goes down once {agency} confirms it." },
  owes: { hi: "{agency} को {amount} देना बाकी है।", gu: "{agency} ને {amount} આપવાના બાકી છે.", en: "You owe {agency} {amount}." },
  owes_none: { hi: "{agency} का कुछ बाकी नहीं है।", gu: "{agency} નું કંઈ બાકી નથી.", en: "You owe {agency} nothing." },
  advance: { hi: "{agency} को {amount} advance दिया हुआ है।", gu: "{agency} ને {amount} એડવાન્સ આપેલા છે.", en: "You have paid {agency} {amount} in advance." },
  // Answers
  confirm_send: { hi: "Order भेज दूं?", gu: "ઓર્ડર મોકલી દઉં?", en: "Shall I send the order?" },
  okay_no: { hi: "ठीक है, रहने दिया।", gu: "બરાબર, રહેવા દીધું.", en: "Okay, I left it." },
  nothing_to_confirm: { hi: "अभी कुछ पूछा नहीं था।", gu: "અત્યારે કંઈ પૂછ્યું નહોતું.", en: "I had not asked anything." },
  not_understood: { hi: "समझ नहीं आया, फिर से बोलिये।", gu: "સમજાયું નહીં, ફરી બોલો.", en: "I did not understand. Please say it again." },
  failed: { hi: "यह नहीं हो पाया। फिर से कोशिश कीजिये।", gu: "આ થઈ શક્યું નહીં. ફરી પ્રયત્ન કરો.", en: "That did not work. Please try again." },
} as const satisfies Record<string, Record<SayLang, string>>;

export type SentenceKey = keyof typeof SENTENCES;
export const ALL_SENTENCES: Record<string, Record<SayLang, string>> = SENTENCES;

export function say(lang: SayLang, key: SentenceKey, values: Record<string, string | number> = {}): string {
  return SENTENCES[key][lang].replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole));
}

const WORDS = {
  cash: { hi: "cash", gu: "રોકડા", en: "cash" },
  online: { hi: "online", gu: "ઓનલાઈન", en: "online" },
  expired: { hi: "expired", gu: "એક્સપાયર", en: "expired" },
  damaged: { hi: "टूटा या खराब", gu: "તૂટેલું કે ખરાબ", en: "damaged" },
  lost: { hi: "खो गया", gu: "ખોવાયું", en: "lost" },
  and: { hi: "और", gu: "અને", en: "and" },
  or: { hi: "या", gu: "કે", en: "or" },
  today: { hi: "आज", gu: "આજે", en: "today" },
  /** An order from before delivery days were given. */
  soon: { hi: "जल्दी", gu: "જલ્દી", en: "soon" },
  ice_cream: { hi: "ice cream", gu: "આઈસ્ક્રીમ", en: "ice cream" },
  cold_drinks: { hi: "cold drink", gu: "કોલ્ડ ડ્રિંક", en: "cold drinks" },
} as const satisfies Record<string, Record<SayLang, string>>;

export const word = (lang: SayLang, key: keyof typeof WORDS): string => WORDS[key][lang];

/** "118 रुपये": plain digits and the word, which the voice reads cleanly. */
export function rupeesSaid(lang: SayLang, amount: number): string {
  const value = `${amount < 0 ? "-" : ""}${Math.abs(Math.round(amount * 100) / 100)}`;
  return `${value} ${{ hi: "रुपये", gu: "રૂપિયા", en: "rupees" }[lang]}`;
}

/** "A, B और C". */
export const listSaid = (lang: SayLang, all: string[], joiner: "and" | "or" = "and"): string =>
  all.length > 1 ? `${all.slice(0, -1).join(", ")} ${word(lang, joiner)} ${all[all.length - 1]}` : (all[0] ?? "");

const LOCALE: Record<SayLang, string> = { hi: "hi-IN-u-nu-latn", gu: "gu-IN-u-nu-latn", en: "en-IN" };

/** "आज", or "11 दिसंबर". */
export const daySaid = (lang: SayLang, day: string, today: string): string =>
  day === today
    ? word(lang, "today")
    : new Intl.DateTimeFormat(LOCALE[lang], { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

/** "आज", or "11 दिसंबर को": the day something comes. */
export const onDaySaid = (lang: SayLang, day: string, today: string): string => {
  const said = daySaid(lang, day, today);
  if (day === today) return said;
  return { hi: `${said} को`, gu: `${said} એ`, en: `on ${said}` }[lang];
};

export const monthSaid = (lang: SayLang, day: string): string =>
  new Intl.DateTimeFormat(LOCALE[lang], { month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

type Told = { type: string; keys: string[]; values: Record<string, string | number> };

/** A reminder, said aloud. */
export function reminderSaid(lang: SayLang, reminder: Told, today: string): string {
  const { type, values } = reminder;
  if (type === "season") {
    const [, group, way] = reminder.keys[0].split(":");
    return say(lang, way === "up" ? "season_up" : "season_down", {
      item: word(lang, group === "ice_cream" ? "ice_cream" : "cold_drinks"),
    });
  }
  return say(lang, type as "late" | "delivery" | "back" | "low" | "month", {
    ...values,
    ...(values.day ? { day: daySaid(lang, String(values.day), today) } : {}),
    ...(values.month ? { month: monthSaid(lang, String(values.month)) } : {}),
  });
}
