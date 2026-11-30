/**
 * The dictionaries behind t().
 *
 * EN: text written in the code in Hindi, with its English.
 * HINGLISH and GU: Hinglish in Latin script and Gujarati, keyed by the text as
 * written in the code (Plan 03, decision 3). The order page and the store's
 * frame have both in full; other screens fall back to English until they are
 * translated.
 *
 * tests/i18n.test.ts fails if a string on screen is missing from EN, or if a
 * string on the order page is missing from HINGLISH or GU.
 */

export const EN: Record<string, string> = {
  // Shared
  "दुकान": "Shop",
  "Data नहीं खुला। Network देखिये।": "Could not load. Check your network.",
  "फिर कोशिश कीजिये": "Try again",
  "वापस": "Back",
  "बंद कीजिये": "Close",

  // Order status, as the shop reads it
  "चालू": "Open",
  "भेजा गया": "Sent",
  "मंज़ूर": "Accepted",
  "रास्ते में": "On the way",
  "पहुँच गया": "Delivered",
  "मना कर दिया": "Declined",
  "रद्द": "Cancelled",

  // A line compared with the last order
  "नया": "New",
  "पिछली बार से ज़्यादा": "More than last time",
  "पिछली बार से कम": "Less than last time",
  "पिछली बार जितना": "Same as last time",

  // Store home
  "नमस्ते": "Hello",
  "नमस्ते, {name}": "Hello, {name}",
  "आज का order": "Today's order",
  "बोल कर order बनाइये": "Build your order by voice",
  "Mic दबाइये, items बोलते जाइये, और “बस” बोलते ही पूरा order सुन लीजिये।":
    "Press the mic, say your items one after another, and say “बस” (done) to hear the whole order.",
  "{name} के catalogue से अपने आप मिल जाएगा।": "Items are matched to {name}'s catalogue for you.",
  "{n} सवाल का जवाब बाकी है।": "{n} questions still need an answer.",
  "Order तैयार है। एक बार सुन कर confirm कर दीजिये।": "The order is ready. Listen once and confirm it.",
  "+{n} और": "+{n} more",
  "Order बोलिये": "Speak an order",
  "जारी रखिये": "Continue",
  "पिछला order दोहराइये": "Repeat last order",
  "इस महीने orders": "Orders this month",
  "{amount} का माल": "{amount} of goods",
  "अभी कोई नहीं": "None yet",
  "पिछला order": "Last order",
  "{n} अपने शब्द": "{n} of your own words",
  "जवाब की रफ़्तार": "Response speed",
  "अभी नापा नहीं": "Not measured yet",
  "बोलने से line तक": "From speaking to a line",
  "सब देखिये": "See all",
  "हाल के orders": "Recent orders",
  "अभी कोई order नहीं": "No orders yet",
  "पहला order confirm करते ही यहाँ दिखेगा।": "Your first order appears here once you confirm it.",
  "बार-बार मंगाया": "Ordered most often",
  "अभी पता नहीं": "Nothing to show yet",
  "कुछ orders के बाद यहाँ आपके सबसे ज़्यादा चलने वाले items दिखेंगे।":
    "After a few orders, your fastest-moving items show up here.",
  "पिछली बार": "Last time",
  "{n} बार": "{n} times",

  // Store: speaking an order
  "बोलते जाइये, order अपने आप बनता जाएगा।": "Keep talking; the order builds itself.",
  "सवाल बाकी": "Questions open",
  "सब हटाइये": "Clear all",
  "Order नहीं खुला। Network देखिये और page दोबारा खोलिये।":
    "Could not open the order. Check your network and reload the page.",
  "Order अभी खाली है": "The order is empty",
  "Mic दबाइये और जैसे रोज़ बोलते हैं वैसे बोलिये। कुछ समझ न आए तो app पूछ लेगा।":
    "Press the mic and speak the way you do every day. If something is unclear, the app will ask.",
  "{n} items · MRP पर अंदाज़ा": "{n} items · estimated at MRP",
  "सुनाइये": "Read it back",
  "भेज दीजिये": "Send",
  "Mic बंद कीजिये": "Turn the mic off",
  "Mic चालू कीजिये": "Turn the mic on",
  "App की आवाज़ की waveform": "Waveform of the app's voice",
  "आपकी आवाज़ की waveform": "Waveform of your voice",
  "जो बोलेंगे वह यहाँ दिखेगा": "What you say appears here",
  "अभी-अभी": "Just now",
  "बोल के देखिये": "Try saying",
  "Catalogue में नहीं मिला": "Not in the catalogue",
  "एक बार देख लीजिये": "Please check this one",
  "{name} हटाइये": "Remove {name}",
  "एक कम": "One less",
  "एक ज़्यादा": "One more",
  "कितने {unit}": "How many {unit}",
  "ठीक": "OK",
  "बोल कर या दबा कर जवाब दीजिये": "Answer by voice or by tapping",
  "बोल रहा हूँ": "Speaking",
  "समझ रहा हूँ…": "Working it out…",
  "सुन रहा हूँ…": "Listening…",
  "Mic दबाइये और बोलिये": "Press the mic and speak",
  "Order में जुड़ेगा": "Adds to the order",
  "सुधार": "A correction",
  "दाम पूछिये": "Ask a price",
  "पूरा order सुनिये": "Hear the whole order",
  "Line हटाइये": "Removes a line",
  "हर item सुनिये": "Hear every item",
  "हटा दिया: {name}": "Removed: {name}",
  "{n} items हटा दीं": "{n} items removed",
  "सुधार: {name}": "Updated: {name}",
  "पूरा order सुनाया · {n} items": "Read the whole order · {n} items",
  "इस server पर आवाज़ बंद है": "Voice is off on this server",
  "इस server पर आवाज़ बंद है: speech key set नहीं है": "Voice is off on this server: the speech key is not set",
  "बोला हुआ order समझा नहीं जाएगा": "Spoken orders cannot be understood",
  "Speech key (SARVAM_API_KEY) set नहीं है, इसलिए mic नहीं चलेगा।":
    "The speech key (SARVAM_API_KEY) is not set, so the mic cannot be used.",
  "Claude key (ANTHROPIC_API_KEY) set नहीं है, इसलिए बोली गई बातें order में नहीं जुड़ेंगी।":
    "The Claude key (ANTHROPIC_API_KEY) is not set, so spoken words are not turned into order lines.",
  "बाकी सब चलता है: पिछला order दोहराइये, गिनती बदलिये और भेजिये।":
    "Everything else works: repeat a past order, change quantities and send it.",
  "पुराने orders खोलिये": "Open past orders",
  "Distributor को भेजिये": "Send to the distributor",
  "इस browser में mic नहीं चलता। Chrome में खोलिये।": "The mic does not work in this browser. Open the site in Chrome.",
  "Mic की अनुमति नहीं मिली। Site settings में mic allow कीजिये।":
    "The mic is not allowed. Allow it in the site settings.",
  "कोई mic नहीं मिला।": "No microphone was found.",
  "कुछ गड़बड़ हुई, फिर कोशिश कीजिये": "Something went wrong. Please try again.",
  "अभी order खाली है": "The order is empty",
  "पहले सवाल का जवाब दीजिये": "Answer the open question first",
  "Summary नहीं बन पाया": "Could not prepare the summary",
  "Order नहीं भेजा जा सका": "Could not send the order",
  "Order distributor को भेज दिया · {n} items, {amount}": "Order sent to the distributor · {n} items, {amount}",
  "Orders में देखिये": "See it in Orders",
  "फिर से बोलिये": "Please say that again",
  "किस item के बारे में? नाम बताइये": "Which item? Say its name",
  "Item पहचान नहीं पाया": "Could not tell which item",
  "जवाब नहीं मिल पाया": "Could not get an answer",
  "जवाब save नहीं हुआ": "Could not save the answer",
  "जवाब मिला: {name}": "Answered: {name}",
  "Order समझने की service जुड़ी नहीं है": "The service that understands orders is not connected",
  "समझ नहीं पाया, फिर से बोलिये": "Did not understand. Please say that again",
  "समझ नहीं आया। Item और कितना चाहिए, बोलिये": "Did not understand. Say the item and how many",
  "समझ नहीं आया": "Did not understand",
  "Order save नहीं हुआ": "Could not save the order",
  "{n} item, {q} सवाल": "{n} items, {q} questions",
  "{n} item order में": "{n} items added",
  "यह जवाब काफ़ी नहीं था, फिर बताइये": "That did not settle it. Please answer again",

  // Store: orders
  "आपके सारे orders और distributor के पास उनकी हालत।": "All your orders, and where each stands with the distributor.",
  "नया order": "New order",
  "Order की स्थिति": "Order status",
  "सब": "All",
  "Distributor के पास": "With distributor",
  "पहुँच गए": "Delivered",
  "मना किए": "Declined",
  "यहाँ कोई order नहीं": "No orders here",
  "Order बोल कर confirm कीजिये, वह यहाँ आ जाएगा।": "Speak an order and confirm it; it will appear here.",
  "कोई order चुनिये": "Select an order",
  "बाईं तरफ़ से order दबाइये, उसकी सारी items यहाँ दिखेंगी।": "Pick an order on the left to see all its items here.",
  "यह order अभी चालू है।": "This order is still open.",
  "{when} को distributor को भेजा। जवाब का इंतज़ार है।": "Sent to the distributor on {when}. Waiting for a reply.",
  "Distributor ने {when} को मंज़ूर किया। माल तैयार हो रहा है।":
    "The distributor accepted it on {when}. Your goods are being prepared.",
  "{when} को माल निकल चुका है।": "Your goods left on {when}.",
  "{when} को माल पहुँच गया।": "Your goods were delivered on {when}.",
  "Distributor ने {when} को मना कर दिया।": "The distributor declined it on {when}.",
  "Distributor का संदेश:": "Message from the distributor:",
  "Order दोहराया नहीं जा सका": "Could not repeat the order",
  "Distributor इस order पर काम शुरू कर चुके हैं, अब वापस नहीं हो सकता":
    "The distributor has already started on this order, so it cannot be taken back",
  "Order वापस नहीं लिया जा सका": "Could not take the order back",
  "चालू order की {n} items हट जाएँगी और यह order उनकी जगह आ जाएगा।":
    "The {n} items in your open order will be removed and replaced by this order.",
  "हाँ, दोहराइये": "Yes, repeat it",
  "रहने दीजिये": "Leave it",
  "यह order distributor के पास से वापस आ जाएगा और नहीं भेजा जाएगा।":
    "This order will be taken back from the distributor and will not be supplied.",
  "हाँ, वापस लीजिये": "Yes, take it back",
  "यही order दोहराइये": "Repeat this order",
  "Order वापस लीजिये": "Take the order back",

  // Store: catalogue
  "Distributor का पूरा माल।": "Everything your distributor stocks.",
  "{n} items। दाम देखिये और अपने बोलने के शब्द सिखाइये।": "{n} items. See prices and teach the app the words you use.",
  "Item खोजिये": "Search items",
  "नाम, brand या बोलने का शब्द": "Name, brand or a word you say",
  "सारे brand": "All brands",
  "कुछ नहीं मिला": "Nothing found",
  "दूसरा नाम लिख कर देखिये, या brand हटा दीजिये।": "Try another name, or clear the brand filter.",
  "Carton में": "Per carton",
  "अपने शब्द": "Your words",
  "carton में {n}": "{n} per carton",
  "खुला माल": "Loose goods",
  "और दिखाइये ({n} बाकी)": "Show more ({n} left)",
  "कोई item चुनिये": "Select an item",
  "दाम देखने या अपने बोलने का शब्द जोड़ने के लिए item दबाइये।": "Pick an item to see its price or add a word you call it.",
  "1 carton में": "In 1 carton",
  "दाम और carton की गिनती distributor तय करते हैं।": "Prices and carton sizes are set by the distributor.",
  "इसे क्या-क्या बोलते हैं": "What you call it",
  "जो नाम आप बोलते हैं वह यहाँ जोड़ दीजिये, app अगली बार उसी से पहचान लेगा।":
    "Add the name you say for it; next time the app will recognise it.",
  "“{word}” हटाइये": "Remove “{word}”",
  "हरे शब्द सिर्फ़ आपकी दुकान के हैं (जोड़े हुए या जवाब से सीखे हुए)। बाकी सबके लिए हैं।":
    "Green words belong to your shop only (added by you, or learned from your answers). The rest are for everyone.",
  "जैसे “सर्फ छोटा”": "e.g. “सर्फ छोटा”",
  "नया शब्द": "New word",
  "जोड़िये": "Add",
  "शब्द जुड़ गया": "Word added",
  "शब्द हट गया": "Word removed",
  "शब्द 2 से 60 अक्षर का होना चाहिए": "A word must be 2 to 60 characters",
  "Save नहीं हुआ, फिर कोशिश कीजिये": "Could not save. Please try again",

  // Store: activity
  "App ने क्या सुना और कितनी जल्दी समझा। Target: बोलने के 3 second में line screen पर।":
    "What the app heard and how fast it understood. Target: a line on screen within 3 seconds of speaking.",
  "सुनी गई बातें": "Things heard",
  "पिछली 100 में से": "Out of the last 100",
  "सुनने में": "To hear",
  "समझने में": "To understand",
  "आधी बार इससे कम": "Half the time, less than this",
  "कुल समय": "Total time",
  "सबसे धीमा {slowest} · {n} बार 3 s से ऊपर": "Slowest {slowest} · over 3 s {n} times",
  "अभी कुछ सुना नहीं": "Nothing heard yet",
  "Order बोलिये, हर बात और उसका समय यहाँ दिखेगा।": "Speak an order; everything heard and its timing shows up here.",
  "कब": "When",
  "क्या सुना": "What was heard",
  "सुनना": "Hearing",
  "समझना": "Understanding",
  "कुल": "Total",
  "3 s के मुकाबले": "Against 3 s",
  "(कुछ सुनाई नहीं दिया)": "(nothing was heard)",
  "सुनना {a}, समझना {b}": "Hearing {a}, understanding {b}",
  "गहरा हिस्सा सुनने का समय है, हल्का हिस्सा समझने का। खड़ी लकीर 3 second का target है। जिन बातों में सिर्फ़ सवाल का जवाब था, उनमें समझने का समय नहीं होता।":
    "The dark part is time spent hearing, the light part understanding. The vertical line is the 3 second target. Where you only answered a question, there is no understanding time.",

  // Store: shop
  "दुकान की जानकारी और app की हालत।": "Your shop's details and the app's health.",
  "Distributor को order पर यही नाम दिखता है।": "The distributor sees this name on your orders.",
  "दुकान का नाम": "Shop name",
  "मालिक का phone": "Owner's phone",
  "ज़रूरी नहीं": "Optional",
  "Save कीजिये": "Save",
  "Save हो गया": "Saved",
  "दुकान का नाम लिखिये": "Enter the shop's name",
  "Phone number में 8 से 15 अंक होने चाहिए": "A phone number has 8 to 15 digits",
  "आपके orders इन्हीं के पास जाते हैं।": "Your orders go to them.",
  "नाम": "Name",
  "यह जानकारी distributor अपनी site से बदलते हैं।": "The distributor changes these details from their own site.",
  "App की हालत": "App health",
  "आवाज़ सुनना और बोलना": "Hearing and speaking",
  "Order समझना": "Understanding orders",
  "Orders का हिसाब": "Order records",
  "चालू है": "Working",
  "जुड़ा नहीं": "Not connected",
  "देख रहा हूँ…": "Checking…",
  "बंद है": "Down",
  "App ने क्या सुना और कितनी जल्दी समझा": "What the app heard and how fast it understood",

  // Many distributors (Plan 03)
  "दूसरे distributor से मंगाइये": "Order it from the other distributor",
  "पिछला बदलाव हटाइये": "Undo the last change",
  "Distributors को भेजिये": "Send to the distributors",
  "एक distributor को भेजिये": "Send to one distributor",
  "भेजने के लिए “भेज दो” बोलिये": "Say “भेज दो” to send",
  "कौन सा item? नाम के साथ बोलिये": "Which item? Say it with its name",
  "{name} पहले से {distributor} से है": "{name} is already from {distributor}",
  "{name} अब {distributor} से": "{name} now from {distributor}",
  "{distributor} के पास {name} नहीं है": "{distributor} does not stock {name}",
  "पिछला बदलाव हटा दिया": "Last change undone",
  "वापस करने को कुछ नहीं है": "Nothing to undo",
  "चालू order में {name} की {n} items हट जाएँगी और यह order उनकी जगह आ जाएगा।":
    "The {n} {name} items in your open order will be removed and replaced by this order.",
};

/**
 * Hinglish in Latin script, the screens' default (Plan 03, decision 3), keyed
 * by the text as it is written in the code.
 */
export const HINGLISH: Record<string, string> = {
  // The frame and the menu
  "Bol ke Order": "Bol ke Order",
  "Speak an order": "Order boliye",
  Dashboard: "Dashboard",
  Orders: "Orders",
  Catalogue: "Catalogue",
  Activity: "Activity",
  "दुकान": "Dukaan",
  Menu: "Menu",
  Main: "Main",
  Distributor: "Distributor",
  "Distributor dashboard": "Distributor dashboard",
  Shop: "Dukaan",
  "Shop dashboard": "Dukaan dashboard",
  "Distributors: {names}": "Distributors: {names}",

  // The front page
  "Speak your order once. Each distributor gets its own list.":
    "Ek baar order boliye. Har distributor ko apni list milti hai.",
  "You hear when each one is accepted, dispatched and delivered.":
    "Har order manzoor hone, maal bhejne aur pahunchne par app aapko bolkar batata hai.",
  "No sign-in: try both sides.": "Sign-in nahin chahiye: dono taraf aazmaiye.",
  "A shopkeeper speaks his order into a phone, and it goes out as two lists, one for each distributor.":
    "Dukaandaar phone mein order bolta hai, aur woh do list ban kar jaata hai, har distributor ke liye ek.",

  // The languages a shop orders in: the Shop and Activity screens (Plan 03, step 5)
  Hinglish: "Hinglish",
  Gujarati: "Gujarati",
  English: "English",
  Languages: "Bhashayein",
  "The order page hears each clip in whichever of these you speak.":
    "Order page aapki har baat inmein se usi bhasha mein sunta hai jo aap bolte hain.",
  "Languages you order in": "Jin bhashaon mein aap order bolte hain",
  "Hindi, or Hindi with English words": "Hindi, ya Hindi mein English shabd",
  "Gujarati, or Gujarati with English words": "Gujarati, ya Gujarati mein English shabd",
  "Starting language": "Shuruaat ki bhasha",
  "When the app can't tell a clip's language, it uses the last one it was sure of, or this one.":
    "Jab app ko baat ki bhasha samajh na aaye, woh pichhli pakki bhasha lagata hai, ya yeh wali.",
  "First heard as {guess} ({sure}), then in {language}": "Pehle {guess} ({sure}) laga, phir {language} mein suna",
  "How sure speech-to-text was of the language": "Speech-to-text bhasha ko lekar kitna pakka tha",

  // The order page: home
  "Start speaking": "Bolna shuru karein",
  "Say your order the way you always do. Each line goes to the right distributor.":
    "Jaise roz bolte hain, waise order boliye. Har item sahi distributor ke paas jayega.",
  "Start the mic": "Mic chalu kijiye",
  "Stop the mic": "Mic band kijiye",
  "Try saying": "Aise boliye",
  "What can I say?": "Kya bol sakte hain?",
  "Adds to the order": "Order mein judega",
  "A correction": "Sudhaar",
  "Ask a price": "Daam poochhiye",
  "Removes a line": "Line hataiye",
  "Order it from the other distributor": "Doosre distributor se mangaiye",
  "Undo the last change": "Pichhla badlaav hataiye",
  "Hear every item": "Har item suniye",
  "Hear the whole order": "Poora order suniye",
  "Send to the distributors": "Distributors ko bhejiye",
  "Send to one distributor": "Ek distributor ko bhejiye",
  "Voice is off on this server": "Is server par awaaz band hai",
  "Spoken orders won't be understood": "Bola hua order samjha nahin jayega",
  "The speech key (SARVAM_API_KEY) is not set, so the mic will not work.":
    "Speech key (SARVAM_API_KEY) set nahin hai, isliye mic nahin chalega.",
  "The Claude key (ANTHROPIC_API_KEY) is not set, so spoken words will not become order lines.":
    "Claude key (ANTHROPIC_API_KEY) set nahin hai, isliye boli hui baatein order mein nahin judengi.",
  "Everything else works: repeat a past order, change quantities and send.":
    "Baaki sab chalta hai: purana order dohraiye, ginti badliye aur bhejiye.",
  "Open past orders": "Purane orders kholiye",

  // Listening
  "Today's order": "Aaj ka order",
  "{n} question open": "{n} sawaal baaki",
  "{n} questions open": "{n} sawaal baaki",
  "{n} item · about {amount}": "{n} item · lagbhag {amount}",
  "{n} items · about {amount}": "{n} item · lagbhag {amount}",
  "{n} item": "{n} item",
  "{n} items": "{n} item",
  "Clear all": "Sab hataiye",
  "Speak: each item appears here as you say it.": "Boliye: har item bolte hi yahan dikhega.",
  "Question": "Sawaal",
  "Not in the catalogue": "Catalogue mein nahin",
  "Check this once": "Ek baar dekh lijiye",
  "Remove {name}": "{name} hataiye",
  "One less": "Ek kam",
  "One more": "Ek zyada",
  "How many {unit}": "Kitne {unit}",
  OK: "Theek",
  "Answer by voice or tap": "Bol kar ya daba kar jawab dijiye",
  "Press the mic and speak": "Mic dabaiye aur boliye",
  "Listening…": "Sun raha hoon…",
  "Understanding…": "Samajh raha hoon…",
  Speaking: "Bol raha hoon",
  "What you say appears here": "Jo bolenge, yahan dikhega",
  "Your voice": "Aapki awaaz",
  "The app's voice": "App ki awaaz",
  Waveform: "Waveform",
  "Done: read it back": "Bas, sunaiye",
  "{n} item added": "{n} item juda",
  "{n} items added": "{n} item jude",
  "{n} question to answer": "{n} sawaal ka jawab dijiye",
  "{n} questions to answer": "{n} sawaalon ka jawab dijiye",
  "Corrected: {name}": "Sudhaar: {name}",
  "Removed: {name}": "Hata diya: {name}",
  "{n} items removed": "{n} items hata diye",
  "Answered: {name}": "Jawab mila: {name}",
  "Read out the whole order · {n} item": "Poora order sunaya · {n} item",
  "Read out the whole order · {n} items": "Poora order sunaya · {n} item",
  "{name} is already from {distributor}": "{name} pehle se {distributor} se hai",
  "{name} now from {distributor}": "{name} ab {distributor} se",
  "{distributor} does not stock {name}": "{distributor} ke paas {name} nahin hai",
  "Last change undone": "Pichhla badlaav hata diya",

  // A line against the last order
  "नया": "Naya",
  "पिछली बार से ज़्यादा": "Pichhli baar se zyada",
  "पिछली बार से कम": "Pichhli baar se kam",
  "पिछली बार जितना": "Pichhli baar jitna",

  // Review and sent
  "Check and send": "Dekhiye aur bhejiye",
  "Add more": "Aur jodiye",
  "Send only to {name}": "Sirf {name} ko bhejiye",
  Send: "Bhej do",
  "Send both orders": "Dono order bhej do",
  "Order sent to {name}": "{name} ko order bhej diya",
  "Both orders sent": "Dono order bhej diye",
  "All orders sent": "Sab order bhej diye",
  "In their inbox now": "Ab unke inbox mein",
  "{n} item is still on the order": "{n} item abhi order par baaki hai",
  "{n} items are still on the order": "{n} item abhi order par baaki hain",
  "Open the rest": "Baaki order kholiye",
  "Start a new order": "Naya order shuru kijiye",
  "See them in Orders": "Orders mein dekhiye",

  // Notices
  "This browser has no mic. Open the page in Chrome.": "Is browser mein mic nahin chalta. Page Chrome mein kholiye.",
  "The mic was not allowed. Allow it in the site settings.":
    "Mic ki permission nahin mili. Site settings mein mic allow kijiye.",
  "No mic was found.": "Koi mic nahin mila.",
  "Something went wrong. Try again.": "Kuch gadbad hui. Phir koshish kijiye.",
  "The order is empty.": "Order abhi khaali hai.",
  "Answer the question first.": "Pehle sawaal ka jawab dijiye.",
  "The summary could not be made.": "Summary nahin ban payi.",
  "The order could not be sent.": "Order nahin bheja ja saka.",
  "Voice is off on this server: the speech key is not set.": "Is server par awaaz band hai: speech key set nahin hai.",
  "Say it again.": "Phir se boliye.",
  "Nothing on the order is for {name}.": "Order mein {name} ke liye kuch nahin hai.",
  "Which item? Say it with its name.": "Kaun sa item? Naam ke saath boliye.",
  "Nothing to undo.": "Wapas karne ko kuch nahin hai.",
  "Which item do you mean? Say its name.": "Kis item ki baat hai? Naam boliye.",
  "No answer was found.": "Jawab nahin mila.",
  "The answer was not saved.": "Jawab save nahin hua.",
  "The order was not saved.": "Order save nahin hua.",
  "The service that understands orders is not connected.": "Order samajhne wali service judi nahin hai.",
  "Didn't understand. Say it again.": "Samajh nahin aaya. Phir se boliye.",
  "Didn't understand. Say the item and how much.": "Samajh nahin aaya. Item aur kitna chahiye, boliye.",
  "That answer was not enough. Say it again.": "Is jawab se baat nahin bani. Phir boliye.",
  "The order did not open. Check the network and reload the page.":
    "Order nahin khula. Network dekhiye aur page dobara kholiye.",

  // A distributor's reply, at the top of the screen
  "{name} accepted your order": "{name} ne aapka order manzoor kiya",
  "{name} dispatched your order": "{name} ne aapka maal bhej diya",
  "{name} delivered your order": "{name} ka order pahunch gaya",
  "{name} declined your order": "{name} ne aapka order mana kar diya",
  "Open Orders": "Orders kholiye",
  "बंद कीजिये": "Band kijiye",

  // What cannot be done now: an item no distributor has, no internet, a key
  "{name} is not available": "{name} available nahin hai",
  "{name} are not available": "{name} available nahin hain",
  "Out of stock": "Stock mein nahin",
  "No internet connection.": "Internet connection nahin hai.",
  "The speech key (SARVAM_API_KEY) and the Claude key (ANTHROPIC_API_KEY) are not set, so the mic will not work.":
    "Speech key (SARVAM_API_KEY) aur Claude key (ANTHROPIC_API_KEY) set nahin hain, isliye mic nahin chalega.",
  "The speech key (SARVAM_API_KEY) was not accepted. Voice is off.":
    "Speech key (SARVAM_API_KEY) reject ho gayi. Awaaz band hai.",
  "The speech key (SARVAM_API_KEY) has no credit left. Voice is off.":
    "Speech key (SARVAM_API_KEY) ka credit khatam ho gaya. Awaaz band hai.",
  "The Claude key (ANTHROPIC_API_KEY) was not accepted. Spoken orders can't be understood.":
    "Claude key (ANTHROPIC_API_KEY) reject ho gayi. Bola hua order samjha nahin jayega.",
  "The Claude key (ANTHROPIC_API_KEY) has no credit left. Spoken orders can't be understood.":
    "Claude key (ANTHROPIC_API_KEY) ka credit khatam ho gaya. Bola hua order samjha nahin jayega.",
};

/**
 * Gujarati, keyed the same way. Like the Hinglish, it keeps the trade's own
 * words in Latin letters (order, item, catalogue, distributor, mic).
 */
export const GU: Record<string, string> = {
  // The frame and the menu
  "Bol ke Order": "Bol ke Order",
  "Speak an order": "Order બોલો",
  Dashboard: "ડેશબોર્ડ",
  Orders: "Orders",
  Catalogue: "Catalogue",
  Activity: "પ્રવૃત્તિ",
  "दुकान": "દુકાન",
  Menu: "મેનુ",
  Main: "મુખ્ય",
  Distributor: "Distributor",
  "Distributor dashboard": "Distributor ડેશબોર્ડ",
  Shop: "દુકાન",
  "Shop dashboard": "દુકાન ડેશબોર્ડ",
  "Distributors: {names}": "Distributors: {names}",

  // The front page
  "Speak your order once. Each distributor gets its own list.":
    "એક વાર order બોલો. દરેક distributor ને પોતાની list મળે છે.",
  "You hear when each one is accepted, dispatched and delivered.":
    "દરેક order મંજૂર થાય, માલ મોકલાય અને પહોંચે, ત્યારે app તમને બોલીને કહે છે.",
  "No sign-in: try both sides.": "Sign-in ની જરૂર નથી: બંને બાજુ અજમાવો.",
  "A shopkeeper speaks his order into a phone, and it goes out as two lists, one for each distributor.":
    "દુકાનદાર phone માં order બોલે છે, અને તે બે list બનીને જાય છે, દરેક distributor માટે એક.",

  // The languages a shop orders in: the Shop and Activity screens (Plan 03, step 5)
  Hinglish: "Hinglish",
  Gujarati: "ગુજરાતી",
  English: "English",
  Languages: "ભાષાઓ",
  "The order page hears each clip in whichever of these you speak.":
    "Order page તમારી દરેક વાત આમાંથી એ જ ભાષામાં સાંભળે છે જે તમે બોલો છો.",
  "Languages you order in": "જે ભાષાઓમાં તમે order બોલો છો",
  "Hindi, or Hindi with English words": "હિન્દી, અથવા હિન્દીમાં English શબ્દો",
  "Gujarati, or Gujarati with English words": "ગુજરાતી, અથવા ગુજરાતીમાં English શબ્દો",
  "Starting language": "શરૂઆતની ભાષા",
  "When the app can't tell a clip's language, it uses the last one it was sure of, or this one.":
    "App ને વાતની ભાષા ન સમજાય ત્યારે તે છેલ્લી ખાતરીવાળી ભાષા, અથવા આ ભાષા વાપરે છે.",
  "First heard as {guess} ({sure}), then in {language}": "પહેલાં {guess} ({sure}) લાગ્યું, પછી {language} માં સાંભળ્યું",
  "How sure speech-to-text was of the language": "Speech-to-text ભાષા વિશે કેટલું ચોક્કસ હતું",

  // The order page: home
  "Start speaking": "બોલવાનું શરૂ કરો",
  "Say your order the way you always do. Each line goes to the right distributor.":
    "રોજ જેમ બોલો છો તેમ order બોલો. દરેક item સાચા distributor પાસે જશે.",
  "Start the mic": "Mic ચાલુ કરો",
  "Stop the mic": "Mic બંધ કરો",
  "Try saying": "આમ બોલો",
  "What can I say?": "શું બોલી શકાય?",
  "Adds to the order": "Order માં ઉમેરાશે",
  "A correction": "સુધારો",
  "Ask a price": "ભાવ પૂછો",
  "Removes a line": "Line કાઢો",
  "Order it from the other distributor": "બીજા distributor પાસેથી મંગાવો",
  "Undo the last change": "છેલ્લો ફેરફાર રદ કરો",
  "Hear every item": "દરેક item સાંભળો",
  "Hear the whole order": "આખો order સાંભળો",
  "Send to the distributors": "Distributors ને મોકલો",
  "Send to one distributor": "એક distributor ને મોકલો",
  "Voice is off on this server": "આ server પર અવાજ બંધ છે",
  "Spoken orders won't be understood": "બોલેલો order સમજાશે નહીં",
  "The speech key (SARVAM_API_KEY) is not set, so the mic will not work.":
    "Speech key (SARVAM_API_KEY) set નથી, એટલે mic નહીં ચાલે.",
  "The Claude key (ANTHROPIC_API_KEY) is not set, so spoken words will not become order lines.":
    "Claude key (ANTHROPIC_API_KEY) set નથી, એટલે બોલેલી વાતો order માં નહીં ઉમેરાય.",
  "Everything else works: repeat a past order, change quantities and send.":
    "બાકી બધું ચાલે છે: જૂનો order ફરી મૂકો, સંખ્યા બદલો અને મોકલો.",
  "Open past orders": "જૂના orders ખોલો",

  // Listening
  "Today's order": "આજનો order",
  "{n} question open": "{n} સવાલ બાકી",
  "{n} questions open": "{n} સવાલ બાકી",
  "{n} item · about {amount}": "{n} item · આશરે {amount}",
  "{n} items · about {amount}": "{n} item · આશરે {amount}",
  "{n} item": "{n} item",
  "{n} items": "{n} item",
  "Clear all": "બધું કાઢો",
  "Speak: each item appears here as you say it.": "બોલો: દરેક item બોલતાં જ અહીં દેખાશે.",
  "Question": "સવાલ",
  "Not in the catalogue": "Catalogue માં નથી",
  "Check this once": "એક વાર જોઈ લો",
  "Remove {name}": "{name} કાઢો",
  "One less": "એક ઓછું",
  "One more": "એક વધારે",
  "How many {unit}": "કેટલા {unit}",
  OK: "બરાબર",
  "Answer by voice or tap": "બોલીને કે દબાવીને જવાબ આપો",
  "Press the mic and speak": "Mic દબાવો અને બોલો",
  "Listening…": "સાંભળું છું…",
  "Understanding…": "સમજું છું…",
  Speaking: "બોલું છું",
  "What you say appears here": "તમે જે બોલશો તે અહીં દેખાશે",
  "Your voice": "તમારો અવાજ",
  "The app's voice": "App નો અવાજ",
  Waveform: "Waveform",
  "Done: read it back": "બસ, સંભળાવો",
  "{n} item added": "{n} item ઉમેરાયું",
  "{n} items added": "{n} item ઉમેરાયા",
  "{n} question to answer": "{n} સવાલનો જવાબ આપો",
  "{n} questions to answer": "{n} સવાલોના જવાબ આપો",
  "Corrected: {name}": "સુધાર્યું: {name}",
  "Removed: {name}": "કાઢી નાખ્યું: {name}",
  "{n} items removed": "{n} items કાઢી નાખ્યા",
  "Answered: {name}": "જવાબ મળ્યો: {name}",
  "Read out the whole order · {n} item": "આખો order સંભળાવ્યો · {n} item",
  "Read out the whole order · {n} items": "આખો order સંભળાવ્યો · {n} item",
  "{name} is already from {distributor}": "{name} પહેલેથી {distributor} પાસેથી છે",
  "{name} now from {distributor}": "{name} હવે {distributor} પાસેથી",
  "{distributor} does not stock {name}": "{distributor} પાસે {name} નથી",
  "Last change undone": "છેલ્લો ફેરફાર રદ કર્યો",

  // A line against the last order
  "नया": "નવું",
  "पिछली बार से ज़्यादा": "ગયા વખત કરતાં વધારે",
  "पिछली बार से कम": "ગયા વખત કરતાં ઓછું",
  "पिछली बार जितना": "ગયા વખત જેટલું",

  // Review and sent
  "Check and send": "જોઈને મોકલો",
  "Add more": "વધુ ઉમેરો",
  "Send only to {name}": "ફક્ત {name} ને મોકલો",
  Send: "મોકલો",
  "Send both orders": "બંને order મોકલો",
  "Order sent to {name}": "{name} ને order મોકલી દીધો",
  "Both orders sent": "બંને order મોકલી દીધા",
  "All orders sent": "બધા order મોકલી દીધા",
  "In their inbox now": "હવે તેમના inbox માં",
  "{n} item is still on the order": "{n} item હજી order પર બાકી છે",
  "{n} items are still on the order": "{n} item હજી order પર બાકી છે",
  "Open the rest": "બાકીનો order ખોલો",
  "Start a new order": "નવો order શરૂ કરો",
  "See them in Orders": "Orders માં જુઓ",

  // Notices
  "This browser has no mic. Open the page in Chrome.": "આ browser માં mic નથી. Page Chrome માં ખોલો.",
  "The mic was not allowed. Allow it in the site settings.": "Mic ની પરવાનગી ન મળી. Site settings માં mic allow કરો.",
  "No mic was found.": "કોઈ mic મળ્યું નહીં.",
  "Something went wrong. Try again.": "કંઈક ખોટું થયું. ફરી પ્રયત્ન કરો.",
  "The order is empty.": "Order હજી ખાલી છે.",
  "Answer the question first.": "પહેલાં સવાલનો જવાબ આપો.",
  "The summary could not be made.": "Summary બની શકી નહીં.",
  "The order could not be sent.": "Order મોકલી શકાયો નહીં.",
  "Voice is off on this server: the speech key is not set.": "આ server પર અવાજ બંધ છે: speech key set નથી.",
  "Say it again.": "ફરી બોલો.",
  "Nothing on the order is for {name}.": "Order માં {name} માટે કંઈ નથી.",
  "Which item? Say it with its name.": "કયું item? નામ સાથે બોલો.",
  "Nothing to undo.": "પાછું લેવા જેવું કંઈ નથી.",
  "Which item do you mean? Say its name.": "કયા item ની વાત છે? નામ બોલો.",
  "No answer was found.": "જવાબ મળ્યો નહીં.",
  "The answer was not saved.": "જવાબ save થયો નહીં.",
  "The order was not saved.": "Order save થયો નહીં.",
  "The service that understands orders is not connected.": "Order સમજવાની service જોડાયેલી નથી.",
  "Didn't understand. Say it again.": "સમજાયું નહીં. ફરી બોલો.",
  "Didn't understand. Say the item and how much.": "સમજાયું નહીં. Item અને કેટલું જોઈએ તે બોલો.",
  "That answer was not enough. Say it again.": "આ જવાબથી વાત ન બની. ફરી બોલો.",
  "The order did not open. Check the network and reload the page.": "Order ખૂલ્યો નહીં. Network તપાસો અને page ફરી ખોલો.",

  // A distributor's reply, at the top of the screen
  "{name} accepted your order": "{name} એ તમારો order મંજૂર કર્યો",
  "{name} dispatched your order": "{name} એ તમારો માલ મોકલી દીધો",
  "{name} delivered your order": "{name} નો order પહોંચી ગયો",
  "{name} declined your order": "{name} એ તમારો order ના પાડ્યો",
  "Open Orders": "Orders ખોલો",
  "बंद कीजिये": "બંધ કરો",

  // What cannot be done now: an item no distributor has, no internet, a key
  "{name} is not available": "{name} ઉપલબ્ધ નથી",
  "{name} are not available": "{name} ઉપલબ્ધ નથી",
  "Out of stock": "Stock માં નથી",
  "No internet connection.": "Internet connection નથી.",
  "The speech key (SARVAM_API_KEY) and the Claude key (ANTHROPIC_API_KEY) are not set, so the mic will not work.":
    "Speech key (SARVAM_API_KEY) અને Claude key (ANTHROPIC_API_KEY) set નથી, એટલે mic નહીં ચાલે.",
  "The speech key (SARVAM_API_KEY) was not accepted. Voice is off.":
    "Speech key (SARVAM_API_KEY) reject થઈ ગઈ. અવાજ બંધ છે.",
  "The speech key (SARVAM_API_KEY) has no credit left. Voice is off.":
    "Speech key (SARVAM_API_KEY) નું credit પૂરું થઈ ગયું. અવાજ બંધ છે.",
  "The Claude key (ANTHROPIC_API_KEY) was not accepted. Spoken orders can't be understood.":
    "Claude key (ANTHROPIC_API_KEY) reject થઈ ગઈ. બોલેલો order સમજાશે નહીં.",
  "The Claude key (ANTHROPIC_API_KEY) has no credit left. Spoken orders can't be understood.":
    "Claude key (ANTHROPIC_API_KEY) નું credit પૂરું થઈ ગયું. બોલેલો order સમજાશે નહીં.",
};
