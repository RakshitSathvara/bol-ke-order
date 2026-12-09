# Bol ke Order

A kirana owner speaks a stock-take in Hinglish, Gujarati or English; the app turns it into one purchase order for each distributor the shop buys from. The Build Spec and Project Plan (`.docx`) in this folder describe the original hackathon scope; this README describes what is built, which now goes beyond them (a distributor site as well as the shop's).

To run it on your own machine with one command and no keys, see [Run with Docker](#run-with-docker). New to the code? Read [Architecture](#architecture) first: how it is built, why, and what must change before it goes live.

## What works today

Two sites in one app, each with its own pages and its own look. The address opens a front page with a button into each site's demo, which needs no sign-in, and under them each site's sign-in, by mobile number and a one-time code, which opens your own shop or business. See [Sign-in and the demo](#sign-in-and-the-demo).

| | Store site `/store` | Distributor site `/distributor` |
|---|---|---|
| Who | The kirana owner | The wholesale distributor |
| Opens at | `/store`, or its button on the front page `/`; signed in, `/store/login` | `/distributor`, its button on the front page, or the top-right button on the store's demo; signed in, `/distributor/login` |
| Language | Hinglish in Latin script first; English and Gujarati from the switch | The same switch; screens in English until translated |
| Accent | Green | Blue |

### Language

Both sites open in Hinglish, written in Latin script, as Activity 2 asks. The `Hinglish | English | ગુજરાતી` switch changes the screens and is remembered on that device. On the store site it is in the top bar on a laptop and in the menu on a phone; on the distributor site, in the sidebar and the phone's top bar. The order page and the store's frame are translated in full; other screens show English until they are. Screen text lives in `lib/i18n/dictionary.ts`, and `tests/i18n.test.ts` fails if a string on screen has no English, or a string on the order page has no Hinglish or Gujarati.

The switch covers the screens only. What the shopkeeper says is heard in Hinglish, Gujarati or English, clip by clip, whichever was spoken (see "Hear" under [What happens when the shopkeeper speaks](#what-happens-when-the-shopkeeper-speaks)), from the languages ticked on the Shop screen. The app's spoken questions, order summary and price answers stay in Hindi for now. On screen that Hindi is written in Latin letters, the way a shop types it on WhatsApp (`lib/i18n/latin.ts`): "Maggi kisse mangayein: Sharma Traders ya Gupta Agency?".

With no sign-in, both sites work on one demo shop and its two distributors, Sharma Traders and Gupta Agency, and anyone with the address can use them. Signed in, each shop and distributor sees only its own. Until codes go by SMS one fixed code works for every number, so treat every account as demo data: see [Sign-in and the demo](#sign-in-and-the-demo) and [Before going live](#before-going-live).

### Store site

The order page is the store's home and has the whole screen. The other screens are in the menu (☰) in the top bar, with Sign out when signed in. In the demo a bar across the top says so, and the top-right corner opens the distributor site.

| Screen | What it is for |
|---|---|
| **Order** `/store` | The store's home: one page in four states. **Home** is one large mic, "Bolna shuru karein". **Listening** starts at once, shows what was heard, and adds each line with a tag for its distributor and a tick; a question is spoken and shown large at the top with up to three buttons. **Review**, after "bas", groups the order by distributor with each one's count and value. **Sent** shows where each order went. A waveform shows your voice as you speak and the app's voice as it answers. "Maggi हटा दो" takes a line off; "Maggi Gupta से मंगाओ" moves it to the other distributor; "वापस" undoes the last change; "पूरा सुनाओ" reads every line; "बस" reads the summary, distributor by distributor, and asks "भेज दूं?"; "भेज दो" sends one order to each distributor at once and says what went to whom, and "सिर्फ Sharma को भेज दो" sends only that one |
| **Dashboard** `/store/dashboard` | Today's order at a glance, this month's orders, recent orders, most-ordered items |
| **Orders** `/store/orders` | Every order, the distributor it went to and where it stands there, with any message they wrote. Repeat a past order (it replaces that distributor's lines on the open order), or take back one the distributor has not acted on |
| **Catalogue** `/store/catalogue` | Its distributors' items and prices (read only), each marked with its distributor and whether it is out of stock, and the words this shop uses for each item. "My items" shows the groceries it picked, and the picks no distributor of its stocks are named |
| **Activity** `/store/activity` | What was heard and how long hearing and understanding took |
| **दुकान** `/store/shop` | Shop details and address, its distributors in every state (linked, waiting for an answer, declined, or asking for the shop), ticking another, naming one that is not with us, and service status |
| **Sign in** `/store/login` | Mobile number, then the code. The demo is a link away |
| **Setup** `/store/setup` | A new shop's three screens: name, address and languages; the distributors to ask; the groceries it stocks, which can be skipped. In Hinglish and Gujarati |

Until a distributor says yes, the order page has no mic: it names who the shop is waiting on, and who asked it. When something cannot be done, the store says so in the screen's language. An item no distributor can supply now, because no catalogue has it or every distributor that has it marked it out of stock, is left off the order, and the app says "Urad Dal अभी available नहीं है।". While the phone is offline, both sites show "No internet connection" in the top bar and the mic does not start; what is said while the connection is down is not kept. A speech or Claude key that is not set, is refused, or has no credit left is named on the order page.

### Distributor site

Signed in, the site is that distributor's own. In the demo, a picker in the top bar chooses whose site it is: Sharma Traders or Gupta Agency. The choice is kept on that device, and every screen shows only that distributor's orders, catalogue and shops. It is not a sign-in: see [Sign-in and the demo](#sign-in-and-the-demo).

| Screen | What it is for |
|---|---|
| **Dashboard** `/distributor` | New orders waiting, orders in progress, this month's value, most-ordered items |
| **Orders** `/distributor/orders` | The inbox. Open an order to see priced lines with item codes; accept (with a message to the shop) or decline, then mark dispatched and delivered. Print an order. New orders appear on their own within 15 seconds |
| **Catalogue** `/distributor/catalogue` | Add items, or tick them from the shared list (no price yet: marked "Price not set"); change prices, case sizes and item codes; mark an item out of stock |
| **Shops** `/distributor/shops` | Shops asking to order from you, to accept or decline; your shops and what each has ordered; the shops you asked or named. Add a shop by name and mobile number. The menu shows how many are asking |
| **Settings** `/distributor/settings` | Business name, address and WhatsApp number |
| **Sign in** `/distributor/login` | Mobile number, then the code |
| **Setup** `/distributor/setup` | A new distributor's three screens: business name, address and WhatsApp number; the shops asking for it, and adding its own; its catalogue from the shared list |

### An order's life

`draft` → **sent** (the store says "भेज दो"; each distributor's lines become one order in that distributor's inbox) → **accepted** → **dispatched** → **delivered**. The distributor can **decline** a sent order instead, and the store can take back (**cancel**) a sent order until the distributor acts on it. Each step is a conditional update, so two clicks can never apply the same step twice.

The store hears of each step the distributor takes. While a store screen is open it re-checks every 15 seconds, and at once when the app comes back into view. An accept, dispatch, delivery or decline shows as a banner at the top, with the distributor's message when they accept or decline. It is said aloud unless the mic is listening, and the Orders and Dashboard screens refresh. The device keeps the statuses already told, so a step taken while the app was closed is told when it opens, and a step told in one tab is not told again in another.

The open order is the whole spoken list, and each line carries its distributor. Sending places each distributor's part in that distributor's inbox on their site, in one transaction; whatever is not sent ("सिर्फ Sharma को भेज दो") stays on the open order. The WhatsApp message with a PDF is not built.

### Sign-in and the demo

- **The demo.** A visitor with no session is in the demo, as before: the store site works for the demo shop and both its distributors, and the distributor site for whichever of Sharma Traders and Gupta Agency its picker chose (the `bko_distributor` cookie; any other id is ignored). A bar across the top says it is the demo. The fixed ids are in `domain/demo.ts`, which the seed loads.
- **Sign-in.** A mobile number, then a code: `/store/login` and `/distributor/login`. Until codes go by SMS, one fixed code, `DEMO_PASSCODE`, works for every number; it lives in `.env.local` and on Vercel only, and is never shown on screen. Five wrong codes lock an account for fifteen minutes. With `DEMO_PASSCODE` and `SESSION_SECRET` both empty, sign-in is off: the pages say so and everyone gets the demo (the Docker setup, unless you give it a code).
- **One number, one side.** A number is a shop or a distributor (`accounts.login_id` is unique). The account is made on its first right code; its first-time setup then makes its shop or business.
- **Sessions.** A signed HttpOnly cookie per site (`lib/auth/session.ts`), for 90 days, so one browser can be a shop on one site and a distributor on the other. A second, plain cookie says only that the device has signed in to that site: with it and no session, the site's pages open the sign-in page instead of the demo, so a shopkeeper whose session ran out does not speak an order into the demo. The sign-in page's demo link clears it.
- **Who sees what.** `lib/auth/guard.ts` decides it for every route: a session gives that account's own shop and its active distributors, or its own distributor; no session gives the demo; a session that ran out gives nothing (401, and the order page says "sign in again"). `proxy.ts` reads the same cookie to send a page to sign-in, or to the setup until it is done, and turns away a write to the API that comes from another website.
- **Links need a yes.** A shop's tick is a request to that distributor, and a distributor's "Add a shop" is a request to that shop (`shop_distributors.status`: pending, active or declined). Only an active link shows the shop that distributor's items and prices, lets it order there, and shows the distributor its orders. A shop the distributor names that is not with us yet (`shop_invites`), and a distributor a shop names (`distributor_requests`), are kept for the team, shown only to whoever typed them, and turn into a request when that number signs up. Nothing is sent to those numbers.

### API

Health: `GET /api/health`.

Sign-in, under `/api/auth`:

- `GET status` — whether this server can sign anyone in
- `POST code { site, phone }` — sends nothing yet (the code is fixed until SMS); refuses a number that is the other site's, or locked
- `POST verify { site, phone, code }` — makes the account on a first visit, sets the session cookie, and answers where to go next
- `POST signout { site }`

Store, under `/api/store` (everything is limited to the signed-in shop, or the demo shop):

- `POST stt` — audio in, transcript out
- `POST parse` — `{ order_id, utterance_id }` in, `{ lines, clarifications, removes_line_indexes }` out, each line with its distributor or a question asking which (needs `ANTHROPIC_API_KEY`)
- `GET orders`, `POST orders` (the open draft), `GET orders/:id`
- `PUT orders/:id/lines` — replace a draft's lines; re-checked and re-totalled in code
- `POST orders/:id/resolve` — answer a line's question by voice or tap
- `POST orders/:id/ask` — answer a spoken price or carton-size question
- `POST orders/:id/summary` — the readback sentence
- `POST orders/:id/send` — place the open order: one order per distributor, or only one distributor's with `{ distributor_id }`. Returns `{ sent, draft }`, the draft holding whatever was not sent
- `POST orders/:id/repeat`, `DELETE orders/:id` (take back a sent order)
- `GET catalogue`, `POST catalogue/:id/aliases`, `DELETE aliases/:id` — this shop's own words
- `GET shop`, `PATCH shop`
- `GET links`, `POST links { distributor_id }` (a request, or a yes to one that asked), `PATCH links/:distributorId { action }` (accept or decline one that asked), `POST links/requests { name, address?, phone }` (a distributor not with us)
- `GET items`, `PUT items { product_keys }` — the groceries it picked from the shared list
- `GET setup`, `POST setup` (screen 1: name, address, languages), `POST setup/done`
- `GET overview`, `GET activity`, `POST tts`, `POST match`

Distributor, under `/api/distributor` (limited to the signed-in distributor, or the one the demo's picker chose):

- `GET overview`, `GET orders`, `GET orders/:id`
- `POST orders/:id/status { action, note? }` — accept, decline, dispatch or deliver
- `GET catalogue`, `POST catalogue`, `PATCH catalogue/:id`
- `GET catalogue/shared`, `POST catalogue/shared { product_keys }` — the shared list, and copying products into this catalogue with no price
- `GET shops` (linked, asking and asked shops, and invitations), `POST shops { shop_name, owner_phone }` (a request or an invitation; not in the demo), `PATCH shops/:id { action }` (accept or decline a shop that asked)
- `GET profile` (with the two demo distributors for the demo's picker, and how many shops are asking), `PATCH profile`
- `GET setup`, `POST setup` (screen 1: name, address, WhatsApp number), `POST setup/done`

## Architecture

Bol ke Order is one Next.js application and one Postgres database. The same deployment serves both sites and their API. Three outside services do the specialised work: Sarvam turns speech into text and text into speech, Claude turns a transcript into order lines, and Supabase holds the data and the audio.

```mermaid
flowchart LR
  subgraph device["Phone or laptop (browser)"]
    store["Store site<br/>microphone, order screen"]
    dist["Distributor site<br/>inbox, catalogue, shops"]
  end
  subgraph app["One Next.js app on Vercel, Mumbai"]
    gate["proxy.ts<br/>origin check"]
    api["API routes<br/>app/api"]
  end
  store --> gate
  dist --> gate
  gate --> api
  api --> db[("Supabase Postgres<br/>orders, catalogue, shops")]
  api --> files[("Supabase Storage<br/>voice clips, cached speech")]
  api --> sarvam["Sarvam<br/>speech to text, text to speech"]
  api --> claude["Claude<br/>transcript to order lines"]
```

| Part | Where | What it does |
|---|---|---|
| Browser | `app/store`, `app/distributor`, `lib/client` | Draws the screens, records the voice and cuts it into clips, plays the app's speech. Holds no keys and never talks to the database or a vendor. |
| Gate | `proxy.ts` | Turns away a write to the API that comes from another website, and sends a page to sign-in or to its setup when the session cookie says so. |
| API | `app/api` | Every read and write. Each route takes the shop or distributor from `lib/auth/guard.ts`: the signed-in account's own, or the demo's. |
| Domain | `domain/` | What is specific to kirana ordering: the order shape, the instructions to the model, the fixed spoken phrases, the catalogue. |
| Adapters | `lib/adapters` | One file per vendor job: `transcribe` and `speak` (Sarvam), `parseOrder` (Claude), `sendPO` (WhatsApp, a stub). |
| Database | `supabase/migrations` | Postgres in Mumbai. Three functions matter most: `match_catalogue_many` finds catalogue candidates for a spoken phrase across the shop's distributors, `replace_order_lines` saves an order's lines in one transaction, and `send_draft` turns the open order into one sent order per distributor in one transaction. |
| Storage | Supabase Storage | Voice clips, and the app's spoken sentences cached by a hash of their text. |

The folder-by-folder map and the rules every route follows are at the end of this file: [Layout](#layout) and [Rules that hold everywhere](#rules-that-hold-everywhere).

### What happens when the shopkeeper speaks

1. **Record.** One tap opens the microphone; the app says nothing first, so he can start at once. The browser sends a clip each time the speaker pauses for 1.5 seconds (`lib/client/utteranceRecorder.ts`).
2. **Hear.** `POST /api/store/stt` passes the clip to Sarvam (`saaras:v4`, codemix mode) with up to 50 names to listen for and no language, so Sarvam guesses the language and says how sure it is. The guess is taken when it is one of the shop's languages (`shops.languages`, ticked on the Shop screen; all three unless changed) and at least 0.85 sure (`lib/stt/language.ts`). Otherwise the clip is heard again in the last language that passed, or before any has, the shop's starting language (`shops.language_code`): left to guess, Sarvam wrote some short Hindi clips in Punjabi script. The 0.85 is provisional, from 18 of the app's own clips; set it from recorded shop phrases. Each clip keeps its first guess, how sure it was and the language kept, and the Activity screen shows them. The route stores the clip and the transcript and returns the transcript. The names come from the catalogue (`domain/keyterms.ts`): what this shop orders first, then the names that cover the most items. Without them, "Parle-G" was heard as "Sparle जी" on real clips. A failed upload is retried once.
3. **Fixed phrases first.** Code, not a model, handles words with a fixed meaning: "बस" reads the summary and asks "भेज दूं?", "पूरा सुनाओ" reads every line and then the summary, and "हाँ" after either sends the orders. "भेज दो", "send it" or "order कर दो" sends at once, whenever it is said, and the app says what went to whom ("ठीक है। Sharma Traders को 3 item, लगभग 2160 रुपये का। … दोनों order भेज दिए।"). "सिर्फ Sharma को भेज दो" sends one distributor's order, "Maggi Gupta से मंगाओ" moves a line to the other distributor if it stocks the item, and "वापस" puts the order back as it was before the last change. Only the bare command counts, because "Maggi 2 carton भेज दो" is an order line. A price or carton question is answered from the catalogue (`domain/speech.ts`, `lib/orders/price.ts`). If a question is open, the words are tried as its answer.
4. **Understand.** Anything else goes to `POST /api/store/parse`. The server cuts the transcript into product phrases, fetches up to five catalogue candidates for each from Postgres, one per product across the shop's distributors, and asks Claude for order lines and questions in a fixed shape. The model also sees each distributor's last order. Code then checks every value (`lib/parse/validate.ts`): a catalogue item must be one of the candidates offered, and anything doubtful becomes a question to the shopkeeper. A line the model understood but could not tie to a catalogue item gets a second lookup in code, by the product and pack it wrote; only a single clear match is taken.
5. **Route.** Code decides each line's distributor (`lib/orders/route.ts`), among those that have the product in stock: a product only one has goes to that one, a product both have goes to whoever supplied it last, and a product never ordered gets a question: "Maggi किससे मंगाएं: Sharma Traders या Gupta Agency?". A product no distributor can supply now, because no catalogue has it or everyone who has it marked it out of stock, is left off, and the app says so. That includes a line the model asked about when the catalogue has nothing close to its name (`askedButInNoCatalogue` in `lib/match/matcher.ts`). A corrected line keeps its distributor while that one has the product in stock, and a line is asked one question at a time.
6. **Save.** The browser merges the result into the draft and saves it with `PUT /api/store/orders/:id/lines`. A correction such as "5 नहीं 8" or "3 कर दो" replaces its line, "Maggi हटा दो" takes a line off, and a product said again while its line is still waiting on him replaces that line instead of adding a second one. The server re-checks and re-totals them, routes by the same rules any line that has neither a distributor nor a question, and replaces the lines in one transaction.
7. **Ask.** A line the app is unsure of carries a question, shown on screen and spoken (`POST /api/store/tts`, Sarvam `bulbul:v4-flash`). The answer comes by voice or tap, and teaches the app that shop's word for the item.
8. **Send.** Each distributor's lines become one `sent` order in that distributor's inbox, which re-checks every 15 seconds; anything not sent stays on the open order. Accept, dispatch and deliver are each a conditional update.

Each utterance records how long hearing and understanding took, shown on the store's Activity screen. The target is a line on screen within 3 seconds of speaking.

### Why it is built this way

The product sets the terms. The user is a shopkeeper on a phone, on patchy mobile data, speaking Hindi and English mixed, with customers waiting. A wrong pack or quantity costs real money. Every shop has its own names for products. Speech and language vendors change quickly in price and quality. The team is small.

- **One application, one database.** Both sites work on the same orders, so one codebase, one deploy and one transaction boundary keep them consistent. At about 11,000 lines there is nothing to gain from separate services. *Revisit when* one part needs to scale or ship on its own.
- **Turn-based voice, not a live call.** A shopkeeper dictates a list with pauses; it is not a conversation. Each clip is an ordinary HTTPS request, which survives a weak connection, costs only for the seconds spoken and runs on serverless hosting. A real-time voice stack needs a connection held open and a server to run, for no gain here. *Revisit when* the app must interrupt or talk over the speaker.
- **Code decides; the model only reads.** Claude does one job: turning messy spoken Hinglish into structured lines. Everything with a consequence is plain, tested code: which distributor gets a line, sending, totals, prices, the readback sentence, an order's state. Model output is treated as untrusted input.
- **Matching happens in the database, before the model.** `match_catalogue_many` scores items by text similarity over names and spoken aliases, across all the shop's distributors; a product two of them stock comes back once, by its `product_key`. It is fast, cheap and explainable, and it improves by adding words, not by rewriting prompts. The model picks among at most five candidates per phrase and cannot invent an item.
- **Each shop teaches its own words.** A word a shop adds, or teaches by answering a question, counts only for that shop and outranks the shared names.
- **When unsure, ask.** Below 0.8 confidence the model must ask instead of guessing, and a line under 0.9 is accepted but flagged on screen. A question costs seconds; a wrong delivery costs a trip.
- **Vendors behind adapters.** Each vendor job is one file with a small interface, so a replacement or a test double is a one-file change.
- **Measured, not assumed.** Timings are stored per utterance, and a set of 41 phrases (`npm run eval`) decides every change to the prompt or the model.

Considered and not chosen: separate services for the two sites, a real-time voice agent, a model that takes actions itself, and letting the browser read the database directly.

### Before going live

The shape above is the one to keep. The parts below were built to demo standard and should change before real shops depend on the app, in this order. Reviewed on 22 Nov 2026.

1. **Codes by SMS.** Sign-in exists, but one fixed code (`DEMO_PASSCODE`) works for every number, so anyone who knows a shop's number can be that shop, read its orders and what it said to the app, and spend the speech and Claude credits. The demo is open to everyone. Sending codes by SMS in India needs the business registered on the operators' DLT system first (the entity, the sender name and the message template). Then `POST /api/auth/code` sends one, a table holds each code with its expiry and tries, and `DEMO_PASSCODE` goes. Until then no real shop's details go in.
2. **Run it like production.** The live site and every developer's laptop share one database today. Give production its own, with backups, and apply `supabase/migrations` through CI instead of by hand. Move to a paid hosting plan (Vercel's free plan is for non-commercial use) and add error alerts. Add per-shop limits on the speech and Claude routes, which have none, and decide how long voice clips are kept: each transcribed clip is stored today, with no expiry.
3. **One call per utterance, handled by the server.** Today the phone makes three calls in a row (`stt`, `parse`, then saving the lines) and merges the order itself (`applyParsed` runs in the browser). Each call adds delay and a place to fail halfway on a poor connection. One server call would be faster and would make the server the only authority on what an order contains.
4. **Enforce who-sees-what in the database.** Row-level security is switched on with no policies, and the server uses the secret key, which bypasses it. The only thing keeping one shop out of another's orders is each route's own filter (`storeScope`, `distributorScope`).

Two product decisions also shape the design:

- **A shop orders from several distributors.** Decided on 29 Nov from the hackathon's Activities: the shop speaks one list and the app splits it by distributor. `shop_distributors` lists who a shop buys from, and each distributor's row of a shared product carries the same `product_key`. `shops.distributor_id` is left from the one-distributor design: still written, no longer read. Stop writing it and drop it in a later migration.
- **Both sides must have the app open.** New orders show up only because the inbox re-checks every 15 seconds, and the shop hears of a distributor's reply only while a store screen is open, or when it next opens. A live product has to push both out, by WhatsApp or a notification; `lib/adapters/sendPO.ts` is still a stub.

## Run with Docker

One command builds and starts the whole app with its own demo database. No keys and no `.env` file are needed.

```bash
docker compose up --build
```

Then open http://localhost:3000. The first build takes a few minutes. It opens on the front page, with a button into the shop's site and one into the distributor's; in either site's demo, the button in the top-right corner opens the other. Sign-in is off unless you give it a code (below), so the sign-in pages say so.

**What works without keys:** both sites, two distributors' catalogues (120 items each, 30 products in both), three past orders with each, the distributor picker, repeating an order, changing quantities, sending each distributor's order to its inbox, and accepting, dispatching and delivering it. Voice needs two vendor keys, so the order screen names the keys that are not set and leaves the mic disabled.

**To switch voice on**, put the keys in a `.env` file next to `docker-compose.yml` and start again:

```
SARVAM_API_KEY=...
ANTHROPIC_API_KEY=...
```

Compose does not read `.env.local`. If your keys are already there for `npm run dev`, point Compose at that file instead of copying them:

```bash
docker compose --env-file .env.local up --build
```

Either way, only the two vendor keys and the sign-in settings reach the container. The database is still the local one.

**To try sign-in**, add a code of 4 to 8 digits to the same `.env` file as `DEMO_PASSCODE=`. Without a `SESSION_SECRET` there, the container makes one for each run, so everyone is signed out when it restarts.

**What runs:**

| Service | What it does |
|---|---|
| `app` | The production server on port 3000 (`Dockerfile`, Next.js standalone output) |
| `db` | Postgres with `supabase/migrations` and `supabase/seed.sql` applied on first start |
| `postgrest`, `gateway` | Serve the database the way Supabase's API does, so the app runs unchanged |
| `seed` | Loads the catalogue and the past orders, then exits |

The local copy has no Supabase Storage, so voice clips are not kept even with keys. The database lives in a Docker volume; to start again from scratch, or after adding a migration:

```bash
docker compose down -v
```

## Setup

1. Copy `.env.example` to `.env.local` and fill in `SARVAM_API_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY` and `ANTHROPIC_API_KEY`. For sign-in, also `SESSION_SECRET` and `DEMO_PASSCODE` (both or neither; see [Sign-in and the demo](#sign-in-and-the-demo)).
2. Create a Supabase project in Mumbai (`ap-south-1`), then run the files in `supabase/migrations/` in name order, followed by `supabase/seed.sql` (SQL editor, or `supabase db push` after `supabase link`).
3. Load the catalogue (safe to run again; it resets prices to the file's):

```bash
npm run seed:catalogue
```

4. Load six past, delivered orders, three with each distributor (made-up demo data; safe to run again):

```bash
npm run seed:orders
```

5. Install and run:

```bash
npm install
```

```bash
npm run dev
```

Open `http://localhost:3000`: it opens on the front page, with a button into each site's demo and each site's sign-in. To watch both sides at once, open each in its own tab; signed in, one browser can be a shop on `/store` and a distributor on `/distributor`.

The microphone needs HTTPS or `localhost`, so testing on a phone means deploying.

### Deploying to Vercel

The Vercel project is connected to this GitHub repository, so every push to
`main` deploys to production on its own. No other branch is built: the `git`
block in `vercel.json` turns those builds off, because the keys below are set
for Production only and a build without them fails.

```bash
npm run vercel:setup          # once, and again after a key changes: copies the keys from .env.local
npx vercel@66 deploy --prod   # deploy by hand from this folder, without pushing
```

Vercel only builds a commit whose author is the GitHub account that owns the
Vercel project (`RakshitSathvara`); a commit made with any other email shows up
there as "Blocked". This clone is set to commit as that account. On a new clone:

```bash
git config user.email "6728581+RakshitSathvara@users.noreply.github.com"
```

`vercel:setup` copies the vendor keys to the project's Production environment.
Run it again after changing a key. `npm run vercel:setup -- --check`
lists what it would send without sending anything, and `-- --deploy` deploys
straight after the setup.

To serve the two sites on separate domains later, point both domains at this one deployment and redirect each domain's `/` to `/store` or `/distributor`; the code already keeps the two apart by path.

## Checks

The rules for commits, branches and pushes are in [CONTRIBUTING.md](CONTRIBUTING.md). `main` deploys to the live site, so read them before the first push.

Two git hooks, switched on by `npm install`, run by themselves: a check for secrets before each commit, and the three checks below before each push.

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
npm test
```

On Vercel the build fails if a required environment variable is missing, the speech key included. Anywhere else the app builds and starts without vendor keys, and a feature that needs a missing key says so.

### The phrase set

`tests/phrases.json` holds 54 phrases, 41 in Hinglish, 9 in Gujarati and 4 in English, with what each should produce: the lines, and any line it should take off. They are typed the way speech-to-text returns them, Gujarati in Gujarati script. Every change to `domain/prompts.ts`, the model or a threshold is judged against it, and it must pass nine in ten or better (49 of 54 today). It calls the real model once per phrase, so it is not part of `npm test` or CI:

```bash
npm run eval
```

To compare models, set `PARSE_MODEL` for that run, for example `PARSE_MODEL=claude-haiku-5-5 npm run eval`.

Results from a laptop, five calls at a time. "Time" is matching plus parsing. The first row is 30 Nov 2026, with the Gujarati and English phrases; the second is 23 Nov, after removal by voice and re-said lines were added; the rest are 21 Nov, on the first 30 phrases.

| Setting | Passed | Median time | Slowest |
|---|---|---|---|
| `claude-sonnet-5-5` with catalogue (current) | 54 of 54 | 1.9 s | 3.6 s |
| `claude-sonnet-5-5` with catalogue | 41 of 41 | 2.3 s | 4.2 s |
| `claude-sonnet-5-5` with catalogue | 30 of 30 | 2.5 s | 3.4 s |
| `claude-sonnet-5-5`, no catalogue | 30 of 30 | 2.1 s | 2.7 s |
| `claude-sonnet-5-5`, no catalogue, `PARSE_THINKING=between_tools` | 30 of 30 | 2.2 s | 3.4 s |
| `claude-haiku-5-5`, no catalogue | 29 of 30 | 1.3 s | 2.0 s |

The eval uses the real matcher when `.env.local` has the Supabase values, over both distributors' catalogues, and accepts either distributor's row of the expected product; set `EVAL_NO_CATALOGUE=1` to skip it. The summary is printed only when the run fails, so set `EVAL_OUT=eval.txt` to keep it: the 29 Nov run with two distributors passed, but its score was not kept. The phrases are typed, clean transcripts. Grow the set from real recordings before trusting these numbers on a noisy shop floor.

## Design

Colours, shadows and the font are tokens in `app/globals.css`; light and dark are decided there once, so components carry no dark-mode classes of their own. The colours come from the logo and app icon: cream paper and navy ink, the icon's orange on the store site and a teal on the distributor's, and the icon's navy for dark mode. Buttons with words on them use a deeper orange than the icon's, so white text on them stays readable; the icon's own orange fills the mic button, which carries only an icon.

The logo is `public/brand/logo-mark.png` and the front page's picture `public/brand/kirana-shopkeeper.webp`. The browser icons are `app/icon.png` and `app/apple-icon.png`, the installed app's icons are in `public/icons/` (with a full-bleed one for launchers that crop), and `app/opengraph-image.jpg` is the picture a shared link shows.

`components/ui.tsx` holds the building blocks (button, card, pill, stat, field) and `components/icons.tsx` the icons. The font is Hind, drawn for interfaces in both Devanagari and Latin, and self-hosted by `next/font` at build time.

Screens fetch their data from the API after loading, so every page is a static shell. Lists that sit beside a detail panel use container queries, so they lay out by their own width and not the screen's.

## Waveforms

`components/Waveform.tsx` draws on a canvas, in three modes:

- **Listening:** bars scroll right to left from the microphone's level, sampled about 22 times a second.
- **Speaking:** the app's own sentence is decoded once to get its shape, drawn in grey, and filled in as playback moves through it.
- **Idle:** a quiet baseline.

Playback stays a plain audio element; the decode is only for drawing, so a failure there never stops the speech.

## Speech

The voice is one line, `TTS_SPEAKER` in `domain/speech.ts`: `ishita_enhi_customer_expressive` on Sarvam's `bulbul:v4-flash`, chosen by ear on 29 Nov from samples of the app's own sentences (`voice-samples/29-nov/`, not committed), after the earlier `shubh_enhi_companion` sounded robotic. `TTS_TEMPERATURE` (0.8, above Sarvam's default 0.6) makes it livelier; lower is steadier. A reply is spoken sentence by sentence: every sentence is requested at once and played in turn, so the voice starts in about half a second even for a long readback, where the whole reply took 2 to 2.6 s. The spoken sentences are short and written as a person says them, because, by Sarvam's own guidance, that matters more than any setting; units are said as words ("70 ग्राम", "1 किलो"). While the app is speaking the mic is paused, so it does not transcribe its own voice.

The summary sentence is written by code, not by a model, so each distributor's item count and the total always match the saved order. So is the full reading for "पूरा सुनाओ": one sentence per saved line, sent to speech in pieces of at most 500 characters and played one after another. The words that mean "I'm done" (`बस`, `हो गया`, …), "read me everything", "send it", "send only this distributor's", "get it from that distributor" and "undo" are fixed lists in the same file.

## The catalogue

`domain/catalogue.csv` is a **draft** written for the demo: common kirana products with plausible packs. Its prices and case sizes are illustrative and not checked against any distributor's list. Replace it with a real export before a pilot. The last column says who stocks each product: `sharma`, `gupta` or both (`sharma|gupta`). Each distributor gets its own row of a product, with its own item code (`BKO-…` for Sharma Traders, `GUP-…` for Gupta Agency), and the rows of one product share a `product_key`, the code in the file. The `aliases` column holds spoken forms (`surf`, `tata नमक`, `parle-g छोटा`), separated by `|`; these do most of the matching work. The distributor can edit prices and add items on their site; reloading the file overwrites those edits.

Words belong to a shop. The names that come with the catalogue are shared by every shop; a word a shop adds, or teaches by answering a question, counts only for that shop and outranks the shared names. The phrase set runs without a shop, so it never sees them. `npm run seed:catalogue -- --forget-learned` deletes every shop's own words.

The catalogue also feeds speech-to-text: up to 50 of its brand and product names go with every clip as hints (`lib/stt/hints.ts`), kept in memory for ten minutes per shop, so a new item is heard correctly within that time.

Matching is a Postgres function, `match_catalogue_many`, using trigram similarity over each item's text and aliases in all the shop's distributors' catalogues; `lib/match/matcher.ts` keeps one row per product. `lib/match/phrases.ts` first cuts the transcript into product phrases and drops order counts.

## Layout

```
app/page.tsx      the front page, with a button into each site (components/Landing.tsx)
app/store/        the store site: (app)/ with its screens
app/distributor/  the distributor site: (app)/ with its screens
app/api/store/    the store's API          app/api/distributor/  the distributor's API
components/       site frame (PortalShell), waveform, icons, UI building blocks
domain/           everything kirana-specific (order schema, parse prompt, speech, catalogue)
lib/auth/         the per-route guard (which shop and distributor) and the origin check
lib/adapters/     one file per vendor: transcribe, parseOrder, speak, sendPO
lib/client/       mic capture, speech playback, waveform maths, the order-status watch, API helpers (browser only)
lib/match/        phrase splitting and the catalogue matcher
lib/stt/          upload checks and the hints for speech-to-text
docker/           the demo database, the API gateway and the server start script for Docker
lib/orders/       a shop's orders: routing lines to distributors, saving, totals, answers, life cycle
lib/shop/         the store's data          lib/distributor/      the distributor's data
lib/parse/        checks on model output, in code
proxy.ts          the origin check in front of the API
scripts/          seed scripts: catalogue and past orders
supabase/         migrations and seed.sql
tests/            unit and adapter contract tests
```

## Rules that hold everywhere

- Vendor keys live only in server environment variables. Nothing here may start with `NEXT_PUBLIC_`.
- Every route decides whose data to read from `lib/auth/guard.ts`, never from the request. Another shop's order is "not found", not "forbidden".
- Audio and transcripts are never written to runtime logs.
- Each vendor sits behind one adapter, so a fallback or a mock is a one-file swap.
- This repo uses Next.js 16; read `AGENTS.md` before changing framework-level code.
