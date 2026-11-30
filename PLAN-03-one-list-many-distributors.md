# Plan 03 — One list, many distributors

Written 29 Nov 2026, from the three Activities (the problem, the build brief and the impact note) and the code as it stands on `main` (6b1db3b). Plan 02 covered the gate and the build weekend. This plan covers what changes so the app does what the Activities describe.

Updated later on 29 Nov:
- **Languages:** Gujarati and English join Hinglish as spoken languages, detected clip by clip (step 5).
- **Delivery:** distributors receive and track orders on the distributor site, not WhatsApp (decision 1).

## Progress

**Added on 30 Nov: each clip is heard in the language it was said in,** the first part of step 5. A shop ticks the languages it orders in on the Shop screen (`shops.languages`, all three by default) and picks a starting language. Each clip goes to Sarvam with no language. The guess is taken when it is one of the shop's languages and at least 0.85 sure; otherwise the clip is heard again in the last language that passed. The Activity screen shows each clip's language and how sure the guess was. The fixed commands ("thai gayu", "mokli do", "kadhi nakho", "paachhu karo"), the parser's prompt and the matcher know Gujarati, and the phrase set has 13 new Gujarati and English phrases: 54 of 54 pass with the catalogue. Left from step 5: the cut-off from the recordings, the `translit` decision, and the app's voice in the clip's language (decision 6).

**Added on 30 Nov: the app says what it cannot do,** in the screen's language, part of steps 9 and 10. A distributor can mark an item out of stock on the Catalogue screen. A product goes to a distributor that has it in stock, and an item none of them can supply now is left off the order with "Urad Dal available nahin hai", shown and said aloud. "No internet connection" shows in both sites' top bar while the phone is offline, and the mic does not start. A speech or Claude key that is not set, is refused or has no credit left is named on the order page. Not built from step 10: keeping the clips said while offline and sending them when the connection is back.

**Added on 29 Nov: the shop hears each distributor's reply as it comes,** the first part of step 9. While a store screen is open it re-checks the orders every 15 seconds, and at once when the app comes back into view. An accept, dispatch, delivery or decline shows as a banner at the top, with the distributor's message when they accept or decline, and is said aloud unless the mic is listening. The "Kal ka order" button and out-of-stock items are not built.

**Changed after the first spoken test, 29 Nov:** no "Boliye" when the mic opens, since he can start at once; a send command sends straight away and says what went to whom (decision 2); and the voice is `ishita_enhi_customer_expressive` at temperature 0.8, chosen by ear.

**Steps 6 and 7, built 29 Nov:** the order page in four states is the store's home, with the other screens behind a menu (decision 4), and the store's screens are in Hinglish in Latin script by default, with English and Gujarati on the switch (decision 3).

**Release 1, built 29 Nov** on the branch `feature/many-distributors`, not yet live: steps 1 to 4 and 8, with decision 2 as recommended.

- **Done:**
  - two distributors in the database and the seed;
  - routing in code, with the distributor question;
  - "sirf Sharma ko bhej do", "Gupta se mangao", "wapas", "teen kar do" and "paav";
  - the readback per distributor, and one order per distributor in its own inbox;
  - the distributor site's picker.

  The phrase set still passes nine in ten.
- **Left from those steps:**
  - the summary says its numbers as digits, not as words;
  - Devanagari and Gujarati digits become plain digits in code, but number words are left to the model;
  - `tests/phrases.json` has no new phrases for routing, moves or undo yet; those are matched in code and covered by unit tests;
  - Gujarati versions of the move and undo commands, which come with step 5;
  - the sent state is a banner until the one page (step 6) has its own.
- **To go live:** the migration and the reseed of the shared database (decision 5), then the deploy, then the `orders.distributor_id` backfill again for any order sent in between.

## Where things stand

The voice pipeline the Activities ask for mostly exists. What differs is the shape of the product: the Activities have one shop ordering from several distributors, on one page in Hinglish. The build has one distributor per shop and a multi-screen store site in English and Devanagari Hindi. Orders reach the distributor on the distributor site, which stays: that is how distributors receive and track orders.

| Asked for | Status on 29 Nov |
|---|---|
| No login, seeded data, mobile-first | Done (6b1db3b) |
| Sarvam Saaras in code-mix mode; Bulbul speaking Hindi | Done |
| With no key, the browser's Web Speech API in `hi-IN` | Not built: without a key, voice is off and the mic is disabled |
| One page with four states: home, listening, review, sent | Not built: six store screens |
| Large Hinglish text in Latin script | Not built: English, with a Devanagari Hindi switch; transcripts arrive in Devanagari |
| Hinglish, Gujarati and English, detected clip by clip (asked on 29 Nov; the Activities start with Hindi and Hinglish only) | Hindi is pinned for every clip (`shops.language_code`). When no language is sent, Sarvam's guess and its confidence are already saved with each clip |
| Cut audio at each 1.5-second pause | 1.2 s (`SILENCE_MS` in `lib/client/utteranceRecorder.ts`) |
| "Boliye" on start; a tick for each new line; otherwise silent | Not built |
| Lines with brand, item, pack, quantity, unit and a distributor tag | Built, without the tag |
| Ask below 0.8 confidence, with up to three tap buttons | Asks below 0.6 (`domain/prompts.ts`) and flags lines below 0.85; tap buttons exist |
| Two distributors, routing in code | Not built: `shops.distributor_id` gives a shop exactly one, and orders carry no distributor |
| "hata do", "teen kar do", "Gupta se mangao", "wapas"; the changed line said aloud | "hata do" and "5 नहीं 8" work. Moving a line, undo and saying the change aloud are not built |
| "bas" groups lines by distributor, marks new, more, less or same, and speaks one summary | Built for one distributor (`deltaVsLast` in `lib/orders/compute.ts`; the readback has a total) |
| Only "bhej do" or "haan bhej do" sends; "sirf Sharma ko bhej do" sends one | After the readback, "haan", "ji", "theek hai", "ok" and "send it" also send (`domain/speech.ts`). No partial send |
| Each distributor gets its own order (the Activities say on WhatsApp) | Delivered on the distributor site instead, by choice. The inbox shows a new order within 15 seconds; the distributor accepts with a message or declines, then marks it dispatched and delivered. One distributor only today |
| "Kal ka order": each distributor's reply read out (the Activities simulate it) | Not built. The distributor site's replies are real, but a distributor cannot yet mark single items out of stock |
| Six silent seconds; unsure words in amber; matching by sound; numerals in any script; a quantity over 3× the last; unknown items; customer chatter; no network | Unknown items are kept as free text, and a failed upload is retried once. The rest is not built |
| The parser sees each distributor's last order | Not built |
| Seed: one shop; Sharma Traders and Gupta Agency, 120 products each, 30 shared, three past orders each | One "Demo Distributor", 233 items, three past orders |
| A 15-item spoken list: 13 or more lines right, under the right distributor, both orders ready within 60 s | Not measured. The phrase set checks one phrase at a time (41 of 41) |

## What to do first, and why

**Give the shop two distributors, in the database and the seed.**

- Routing, the per-distributor summary, the two orders in two inboxes, "sirf Sharma ko bhej do", "Gupta se mangao" and the success test all need it.
- It is the one change that touches the database, which the live site and every laptop share, so it has to be done as additive migrations before any code relies on it (CONTRIBUTING, rule 7).
- The README calls "one distributor per shop" the hardest thing to change later. The Activities have made that call: the shop orders from several.

**In parallel (You): record 20 to 30 real shop phrases in each of Hinglish, Gujarati and English**, a few of them switching language part-way. Step 5's settings come from these recordings, and making them needs no code.

## Decisions

1. **The distributor site. Decided on 29 Nov: it stays, and it is how distributors receive and track orders.** Orders are not sent on WhatsApp. With two distributors and no sign-in, the site needs a picker in its top bar for Sharma Traders or Gupta Agency, and it shows only the chosen distributor's orders, catalogue and shops.
2. **What sends. Changed on 29 Nov, after the first spoken test:** "bhej do", "send it" and "order kar do" send at once, whenever they are said, and the app says what went to whom; after the "bas" readback ("Bhej doon?"), a "haan" sends too. Asking for a second "bhej do" felt like a chore. What was recommended before that:

   Activity 2 sends only on "bhej do" or "haan bhej do". Today a bare "haan" or "ok" after the readback also sends, and so does "send it", which you asked for earlier. *Recommended:* only the spoken send command sends, in each of the three languages:
   - "bhej do" or "haan bhej do";
   - "mokli do" or "haa mokli do";
   - "send it" or "yes, send it".

   A bare "haan", "haa" or "ok" does not send. In a noisy shop a stray yes should not send an order, and the impact note names trust as the second risk.
3. **Screen language.** Activity 2 shows Hinglish in Latin script. *Recommended:* make Hinglish (Latin) the store's default, in place of the Devanagari Hindi, with English and Gujarati as the other choices on the switch. Spoken input is a separate matter: step 5 detects Hinglish, Gujarati or English clip by clip, whatever the screen shows.
4. **The other store screens.** Activity 2 asks for one page. *Recommended:* the one page becomes the store's home, and Orders, Catalogue, Activity and Shop stay behind a small menu. They work, and they help a demo. The alternative is to remove them.
5. **The live demo data.** The new seed replaces the demo shop's catalogue and orders on the live site, because there is one database. *Recommended:* accept that and reseed once, after the migrations. Plan 02's decision 2, a separate production database, would avoid it; it was not acted on.
6. **The app's voice.** *Recommended:* answer in the language of the last clip that passed detection: Gujarati for Gujarati, Hindi for Hinglish, English for English. Bulbul v4 Flash speaks all three. Every fixed sentence ("Boliye", the questions, the summary, "Dono order bhej diye") then needs three versions, and the model writes its questions in the language it is given. The alternative is Hindi only, as Activity 2 says, which saves that work.

## Done when

- [x] Seed: one shop buying from Sharma Traders and Gupta Agency, 120 products each with MRP and case size, 30 of them stocked by both, and three past orders with each.
- [x] Routing: an item only one distributor stocks goes to that one; one both stock goes to whoever supplied it last; one never ordered makes the app ask "Maggi kisse mangayein: Sharma Traders ya Gupta Agency?".
- [ ] One page, four states: a large "Bolna shuru karein" mic; listening, with the transcript and lines tagged by distributor colour; review, grouped by distributor; sent.
- [ ] Hinglish in Latin script on that page by default, with English and Gujarati on the switch. Transcripts are in Latin script.
- [ ] Languages on the go: each clip is detected as Hinglish, Gujarati or English. A guess is taken only at or above the cut-off; a doubtful clip is transcribed again in the last language that passed. A list that switches language part-way gives the right lines.
- [ ] "Boliye" on start; a tick for each new line and otherwise silence; a 1.5 s pause; a question below 0.8 confidence, with up to three tap buttons.
- [ ] "hata do", "teen kar do", "Gupta se mangao" and "wapas", and their Gujarati and English counterparts, work by voice, and the app says the changed line aloud.
- [ ] "bas", "ho gaya" or "thai gayu" gives "Sharma Traders ko aath items, Gupta Agency ko chaar, kul lagbhag 18,400 rupaye. Bhej doon?", or the same in the language of decision 6, with every line marked new, more, less or same against that distributor's last order.
- [ ] Sending follows decision 2, and "sirf Sharma ko bhej do" holds Gupta's order. Each order lands in its own distributor's inbox, and the sent screen shows where each went. After the last, "Dono order bhej diye".
- [ ] The distributor site has a picker for Sharma Traders and Gupta Agency, and each sees only its own orders. Accepting an order can mark single items out of stock.
- [ ] "Kal ka order" reads out, per distributor, what was accepted and which items are out of stock, from the distributor site's real replies, and names any order with no reply yet.
- [ ] The eight "when things go wrong" cases in Activity 2 behave as written.
- [ ] Without a Sarvam key, the browser's speech works both ways, in the shop's starting language.
- [ ] The success test passes three runs in a row: a 15-item spoken list gives 13 or more correct lines under the right distributor, with both orders in their inboxes within 60 s of the first word. One run is in Gujarati and one switches language part-way.
- [ ] The phrase set still passes nine in ten or better (`npm run eval`), with new phrases for routing, corrections, Gujarati and English.
- [ ] README and pitch deck tell the same story as the app.

## Out of this plan

- Sending orders on WhatsApp, by link or through the Business API. Distributors receive orders on the distributor site (decision 1); WhatsApp can come later as a second way to reach a distributor.
- A notification when an order arrives. The inbox re-checks every 15 seconds while it is open; nothing buzzes a phone.
- More than two distributors on screen. The data model allows any number.
- Languages beyond Hinglish, Gujarati and English. The impact note starts with Hindi and Hinglish only; Gujarati and English were added on 29 Nov.
- Understanding orders without the Anthropic key. Activity 2 asks for a fallback for speech only, so with no Anthropic key the app still hears but makes no lines.
- Sign-in, row-level security rules and the rest of the README's "Before going live".

## What you need to set up first

| What | Needed for |
|---|---|
| 20 to 30 real shop phrases recorded in each of Hinglish, Gujarati and English, a few switching language part-way | Step 5: the detection cut-off, and whether to switch to `translit` mode |
| An Android phone with Chrome and mobile data | The real-phone runs of the success test |
| Sarvam and Anthropic top-ups | The success test calls both for every run, and step 5 sends a doubtful clip twice |
| Decisions 2 to 6 | Steps 2 and 5 to 8 |

## Steps

Each step says who does it, **You** or **Code**, and its rough size: S is an hour or two, M about half a day, L a day or more. If time is short, steps 1 to 4 and 8 make the demo match the pitch. Steps 6 and 7 make it match the brief, and step 5 adds Gujarati and English.

1. **Several distributors in the database (Code, M).** One additive migration:
   - `shop_distributors (shop_id, distributor_id)`: the distributors a shop buys from.
   - `catalogue_items.product_key`: one product across distributors, so the 30 shared items are known to be the same product. Each distributor keeps its own row, item code and price.
   - `order_lines.distributor_id`: a draft is the whole spoken list, and each line carries its distributor, so moving a line is a one-field change.
   - `orders.distributor_id`: sending splits the draft into one sent order per distributor, each in that distributor's inbox.
   - `order_lines.out_of_stock`: set by the distributor when accepting (step 9).
   - Keep `shops.distributor_id` until no code reads it, then drop it in a later migration.
   - Matching: `match_catalogue` takes one distributor. Add a new function that takes the shop's distributors and returns one candidate per product, listing who stocks it. Leave the old one in place until the new code is live.
2. **The new seed (Code, M).**
   - `domain/catalogue.csv` gains `distributor` and `product_key` columns: 120 rows for each distributor, with 30 product keys under both. Spoken names (`aliases`) stay in Latin and Devanagari.
   - `supabase/seed.sql` renames "Demo Distributor" to Sharma Traders (keeping `DEMO_DISTRIBUTOR_ID`) and adds Gupta Agency with a new fixed id in `domain/demo.ts` and `scripts/lib.mjs`. It links the shop to both.
   - `scripts/seed-orders.mjs` writes three past orders per distributor.
   - `order_lines.catalogue_item_id` has no delete rule, so an item still on an order cannot be deleted. The reseed replaces the demo orders before it replaces the catalogue.
3. **Routing, in code (Code, M).** A pure function, `lib/orders/route.ts`, with unit tests:
   - stocked by one distributor: that one;
   - stocked by both: whoever supplied it last;
   - never ordered from either: ask, with both names as tap buttons;
   - not in the catalogue: keep the words, mark the line "catalogue mein nahi", and ask the same question.

   The answer is remembered for that product. "Gupta se mangao" moves a line, which only works if the other distributor stocks the product; otherwise the app says so.
4. **The parser and the fixed phrases (Code, M).**
   - The prompt gets each distributor's last order, and its "ask below 0.6" rule becomes 0.8, with the 0.85 flag moved to match.
   - New intents: "teen kar do" (set a quantity) and "Gupta se mangao" (move).
   - "wapas" (undo) is matched in code, like "bas".
   - Add "paav" to the size words.
   - Numerals in any form ("do", "2", "two", "२") are normalised in code before parsing.
   - Grow `tests/phrases.json` with routing, moves and undo, and re-run `npm run eval`. It must still pass nine in ten.
5. **Languages on the go: Hinglish, Gujarati, English (Code, M).**
   - **Shop setting:** the shop lists the languages it speaks, Hindi (which covers Hinglish), Gujarati and English, in a new `shops.languages`. The existing `shops.language_code` becomes the starting language.
   - **Detection:** each clip goes to Sarvam with no language (`lib/adapters/transcribe.ts` already allows that). The guess is taken when it is one of the shop's languages at or above the cut-off. Otherwise the clip is transcribed again in the last language that passed.
   - **Evidence from the app's own clips (21–28 Nov):**
     - Hindi: 14 guesses, all scoring 0.92 to 1.00.
     - English: 1 guess, scoring 0.97.
     - Punjabi: 2 guesses, both wrong, scoring 0.40 and about 0.74.
     - Gujarati: 1 guess, scoring 0.67.

     A cut-off of 0.85 separates them, but that is 18 clips with almost no real Gujarati. Set the real cut-off from the recordings.
   - **Hinglish has no code of its own.** Sarvam returns it as Hindi with the English words kept as spoken, and Gujarati mixed with English works the same way. The app names the language; Sarvam never reports "Hinglish".
   - **One script:** `translit` mode returns every transcript in Latin script whatever the language. That gives one script for the screen (Activity 2) and for catalogue matching, whose spoken names are in Latin and Devanagari. Without it, Gujarati comes back in Gujarati script and matches nothing. Before switching from `codemix`, check on the recordings that brand names and numbers come through intact.
   - **Gujarati fixed phrases and parser:**
     - "thai gayu" means done;
     - "mokli do" means send;
     - "kadhi nakho" means remove;
     - numbers such as "be" (2) and "tran" (3).

     Add Gujarati and English phrases to `tests/phrases.json`. The keyterms (names to listen for) stay as they are.
   - **The app's voice** follows decision 6.
   - **Activity screen:** shows the detected language and its confidence for each clip, so a wrong guess can be seen on a phone.
6. **One page, four states (Code, L).** `/store` becomes the page, built on the pipeline in `OrderDesk.tsx`:
   - **Home:** the mic.
   - **Listening:** says "Boliye", shows the transcript after each pause, adds lines with a distributor colour tag, and plays a tick for each new line, made in the browser with no sound file.
   - **A question** stops listening, asks aloud, shows up to three buttons, and resumes listening.
   - **Review:** the lines grouped by distributor, each marked new, more, less or same, with totals.
   - **Sent:** where each order went (step 8).
   - The other screens sit behind a menu, per decision 4, and the top-right switch to the distributor site stays.
   - Move `SILENCE_MS` to 1500.
7. **Screen languages (Code, M).**
   - `hinglish` (Latin script) takes the Devanagari Hindi's place on the switch and becomes the default, with English and Gujarati as the other choices (decision 3). The one page is written first.
   - Transcripts are already in Latin script if step 5 moves to `translit`. If it does not, transliterate each transcript on the server after speech-to-text with Sarvam's transliteration, and keep that only if the measured delay is small.
8. **Finish and send (Code, M).**
   - "bas", "ho gaya" or "thai gayu" speaks the summary, built in code with the numbers as words in the voice's language: "Sharma Traders ko aath items, Gupta Agency ko chaar, kul lagbhag 18,400 rupaye. Bhej doon?".
   - Sending follows decision 2. Each distributor's lines become one order in that distributor's inbox. "sirf Sharma ko bhej do" sends one order and keeps the other as a draft.
   - The sent screen lists each order with its distributor and total, then says "Dono order bhej diye" after the last.
   - **Distributor site (decision 1):**
     - a picker for Sharma Traders or Gupta Agency in the top bar, remembered on that device;
     - its dashboard, inbox, catalogue, shops and settings show only the chosen distributor's;
     - without a sign-in, the picker is the only thing that tells the two apart.
9. **Kal ka order: the distributors' replies (Code, M).**
   - On the distributor site, accepting an order can mark single items out of stock, next to the message to the shop that exists today.
   - The shop's "Kal ka order" button reads out each distributor's real reply: what was accepted and what is out of stock. For example: "Sharma Traders ne saat items accept kiye, Parle-G chhota abhi stock mein nahi hai". It also shows the replies on screen, and names any order with no reply yet.
   - For a one-person demo, the top-right switch opens the distributor site to accept the orders before the button is pressed. Nothing is simulated.
10. **When things go wrong (Code, M).**
    - Six seconds with nothing usable: "Awaaz saaf nahi aayi, phir se boliye", and the list is kept.
    - A quantity over three times that distributor's last: "Baarah carton? Pakka?".
    - A word that could be two products: the line turns amber and the app asks "Parle-G bola ya Monaco?".
    - Matching by sound: a phonetic key over each name's Latin spelling, scored next to the spelling match. Keep it only if the phrase set does not get worse.
    - Speech with no item in it is ignored without a notice.
    - No network: keep the clips in order, show "Network nahi hai", and send them when the browser reports it is back online.
11. **Browser speech without a key (Code, M).**
    - With no Sarvam key, listen with the browser's `SpeechRecognition` and speak with `speechSynthesis`, in the shop's starting language. The browser cannot detect the language, so step 5 does not apply here.
    - The order screen says which is in use.
    - Chrome's recognition still needs the network, because it runs on Google's servers.
12. **The success test (Code, M).**
    - `npm run eval:list`, outside CI like `npm run eval`. It writes a 15-item list across both distributors, speaks it with Bulbul into clips, and sends them through the same speech-to-text, detection, parsing and routing as the app.
    - It checks for 13 or more correct lines under the right distributor, and for both orders saved to their inboxes within 60 s of the first clip.
    - Three runs: one in Hinglish, one in Gujarati, and one that switches language part-way. Record the results in the README.
13. **Real-phone runs (You).** On an Android phone in Chrome, speak a 15-item list the way you would in the shop, once in Hinglish and once in Gujarati, with each distributor's page open on a second screen. Count the correct lines, and time from the first word to both orders appearing in their inboxes.
14. **README and pitch deck (Code, S).**
    - **README:** what works, the languages, routing in the architecture section, and "one distributor per shop" in "Before going live" replaced by what was chosen.
    - **Pitch deck:**
      - the problem as several suppliers;
      - the solution as one list, in Hinglish, Gujarati or English, split by distributor, with each order delivered to that distributor's order page;
      - distributors who need only a web page, with nothing to install;
      - a pilot of 5 to 10 shops with two distributors;
      - the two new measures: nine in ten orders filled without a call back, and the share of orders that span more than one distributor (under a quarter means rethink);
      - the main risk: brand and marketplace voice ordering, and trust.

      Then reprint the PDF.

## To check while building

- **The shared database.** Migrations must leave the live code working until the new code is deployed. A seed run from a laptop changes the live demo.
- **The distributor must have the page open.** A new order appears because the inbox re-checks every 15 seconds; nothing buzzes a phone. For the demo, keep each distributor's page open. For a pilot, it needs a notification.
- **The picker is not a sign-in.** Anyone with the address can choose either distributor and accept or decline its orders. That is fine for a demo; a pilot needs sign-in first.
- **Questions cost time.** Asking below 0.8 instead of 0.6 means more questions. Watch the 60-second target in step 12 and tune the threshold on recordings, not by feel.
- **The first clip after a switch.** A short Gujarati phrase straight after Hindi may score below the cut-off and be heard again as Hindi. The recordings that switch part-way show whether a guess in one of the shop's own languages can be taken at a lower cut-off than a guess outside them.
- **Short clips carry little language.** "Parle-G be carton" is mostly a brand and a number, so detection leans on very few words. The keyterms help with names, not with the language.
- **Words shared across the languages.** "be" is Gujarati for two and also an English word, and "do" is Hindi for two. The parser decides from the whole phrase. The numeral normalising in step 4 must not turn every "be" into 2.
- **Latency per clip.** Routing is in code and costs nothing, but a doubtful clip in step 5 costs a second speech-to-text call, and a transliteration call in step 7 adds another round trip. Measure both.
- **Habits change with decision 2.** If a bare "haan" no longer sends, the readback has to say so: "Bhej doon? 'Bhej do' boliye."
- **Shared products and the comparison.** `deltaVsLast` matches lines by catalogue item. A shared product has two items, one per distributor, so the comparison has to match by `product_key` and distributor.

## How this plan differs from the Activities

- **Orders reach distributors on the distributor site** (decision 1), where the Activities send each order on WhatsApp. These lines say WhatsApp; update them if the Activities can still be edited:
  - Activity 1, step 5;
  - Activity 2, step 6 ("WhatsApp par bhejo") and its build detail about `wa.me` links;
  - Activity 3, the "Who benefits" and "What changes" paragraphs.
- **"Kal ka order" reads the distributors' real replies** (step 9), where Activity 2 simulates them.
- **The other store screens stay behind a menu** (decision 4), where Activity 2 asks for one page.
- **Gujarati and English are spoken and shown** (step 5, decisions 3 and 6), where the impact note starts with Hindi and Hinglish only.
- **Without the Anthropic key, nothing turns speech into lines.** Activity 2 gives speech a fallback but not parsing.

## What comes next

1. Plan 04, for the finale if shortlisted: what Plan 02 called Plan 03. That means rehearsals on a second network, the deploy freeze, a database dump, and the Project Plan's finale checklist.
2. Hardening: the README's "Before going live" list. Sign-in comes first now that the app has none, and a notification for new orders second.
