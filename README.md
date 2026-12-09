# Bol ke Order

A kirana owner speaks a stock-take in Hinglish, Gujarati or English; the app turns it into one purchase order for each distributor the shop buys from. The Build Spec and Project Plan (`.docx`) in this folder describe the original hackathon scope; this README describes what is built, which now goes beyond them (a distributor site as well as the shop's).

To run it on your own machine with one command and no keys, see [Run with Docker](#run-with-docker). New to the code? Read [Architecture](#architecture) first: how it is built, why, and what must change before it goes live.

## What works today

Two sites in one app, each with its own pages and its own look. There is no sign-in: the address opens a front page with a button into each site, and the button in the top-right corner of each site opens the other.

| | Store site `/store` | Distributor site `/distributor` |
|---|---|---|
| Who | The kirana owner | The wholesale distributor |
| Opens at | `/store`, or its button on the front page `/` | `/distributor`, its button on the front page, or the top-right button on the store site |
| Language | Hinglish in Latin script first; English and Gujarati from the switch | The same switch; screens in English until translated |
| Accent | Green | Blue |

### Language

Both sites open in Hinglish, written in Latin script, as Activity 2 asks. The `Hinglish | English | ગુજરાતી` switch changes the screens and is remembered on that device. On the store site it is in the top bar on a laptop and in the menu on a phone; on the distributor site, in the sidebar and the phone's top bar. The order page, the store's frame and the customer, stock, accounts, monthly draft, pending orders and payments screens are translated in full; other screens show English until they are. Screen text lives in `lib/i18n/dictionary.ts`, and `tests/i18n.test.ts` fails if a string on screen has no English, or a string on the order page has no Hinglish or Gujarati.

The switch covers the screens only. What the shopkeeper says is heard in Hinglish, Gujarati or English, clip by clip, whichever was spoken (see "Hear" under [What happens when the shopkeeper speaks](#what-happens-when-the-shopkeeper-speaks)), from the languages ticked on the Shop screen. The helpers answer in the language they were spoken to in (`lib/assistant/say.ts`); the order page's own questions, summary and price answers stay in Hindi for now. On screen that Hindi is written in Latin letters, the way a shop types it on WhatsApp (`lib/i18n/latin.ts`): "Maggi kisse mangayein: Sharma Traders ya Gupta Agency?".

Both sites work on one demo shop and its two distributors, Sharma Traders and Gupta Agency. Anyone with the address can use both, so treat the live site as a demo: see [No sign-in](#no-sign-in) and [Before going live](#before-going-live).

### The four helpers

They share one set of data: stock, orders, rates and payments. The shopkeeper talks to all of them through the same mic, in his own words, on any store screen.

- **Helping hand** (customer bills): says what is in the shop, suggests a similar item for a finished one, totals the bill, and takes the goods off the stock once it is paid.
- **Accountant**: sales, cost of goods, profit and losses for a day, split into cash and online. It speaks only when asked. Paying an agency is not a loss and is shown apart.
- **Notifier**: late and expected deliveries, a pending item back in stock, low stock, the monthly draft and season goods. Each is told once while the app is open, the most urgent first, and each type can be turned off on the Shop screen.
- **Manager**: a monthly draft for each agency, from what the shop bought and sold: expected sales, less what is in the shop, less what is on the way. Code works it out, with no AI, and each line says why. Nothing is sent by itself.

Sending an order, closing a bill, recording a payment, confirming a delivery and taking goods off the stock are done only after a yes.

### Store site

The order page is the store's home and has the whole screen. The other screens are in the menu (☰) in the top bar, and the top-right corner opens the distributor site.

| Screen | What it is for |
|---|---|
| **Order** `/store` | The store's home: one page in four states. **Home** is one large mic, "Bolna shuru karein". **Listening** starts at once, shows what was heard, and adds each line with a tag for its distributor and a tick; a question is spoken and shown large at the top with up to four buttons. **Review**, after "bas", groups the order by distributor with each one's count and value, and shows every in-stock agency's rate for an item side by side: tap one to switch. **Sent** shows where each order went. A waveform shows your voice as you speak and the app's voice as it answers. "Maggi हटा दो" takes a line off; "Maggi Gupta से मंगाओ" moves it to the other distributor; "वापस" undoes the last change; "पूरा सुनाओ" reads every line; "बस" reads the summary, distributor by distributor, and asks "भेज दूं?"; "भेज दो" reads the total, asks "भेज दूं?" and, after a yes, sends one order to each distributor and says what went to whom; "सिर्फ Sharma को भेज दो" does it for only that one. These are examples: any words with the same meaning work |
| **Customer** `/store/customer` | The bill of the customer at the counter, in large text and its own colour. Items are added by voice only. Closed bills of the day can be cancelled, and goods returned |
| **Pending orders** `/store/pending` | Items no agency has. When one is back, the rate of each agency that has it, and "Add to order". The cart in the top bar shows how many wait |
| **Monthly draft** `/store/monthly` | What to order this month from each agency, with last month's quantity and a reason. Change, leave out, skip or approve; approving moves the items to the open order |
| **My stock** `/store/stock` | What is in the shop, low items first: count, selling price, average cost and every change. Count again, or take off expired, damaged or lost goods |
| **Payments** `/store/payments` | What is owed to each agency. Either side records a payment and the other confirms it; only confirmed ones count. A record only: no money moves |
| **Day's accounts** `/store/accounts` | One day's sales, cost, profit and losses |
| **Dashboard** `/store/dashboard` | Today's order at a glance, today's reminders, this month's orders, recent orders, most-ordered items |
| **Orders** `/store/orders` | Every order, the distributor it went to, each step with its time, and the delivery day. When an agency accepts only part, what to do with the rest. After delivery, "Check your delivery": all received, or the good quantity and what was wrong. Repeat a past order (it replaces that distributor's lines on the open order, and an item out of stock gets a question), or take back one the distributor has not acted on |
| **Catalogue** `/store/catalogue` | Both distributors' items and prices (read only), each marked with its distributor and whether it is out of stock, and the words this shop uses for each item |
| **Activity** `/store/activity` | What was heard and how long hearing and understanding took |
| **दुकान** `/store/shop` | Shop details, languages, which reminders to give, its distributors and service status |

When something cannot be done, the store says so in the screen's language. An item no distributor can supply now, because no catalogue has it or every distributor that has it marked it out of stock, goes to the pending orders, and the app says "Urad Dal अभी available नहीं है। Pending orders में रख दिया।". While the phone is offline, both sites show "No internet connection" in the top bar and the mic does not start; what is said while the connection is down is not kept. A speech or Claude key that is not set, is refused, or has no credit left is named on the order page.

### Distributor site

A picker in the top bar chooses whose site it is: Sharma Traders or Gupta Agency. The choice is kept on that device, and every screen shows only that distributor's orders, catalogue and shops. It is not a sign-in: see [No sign-in](#no-sign-in).

| Screen | What it is for |
|---|---|
| **Dashboard** `/distributor` | New orders waiting, deliveries by day, problems reported, this month's value, most-ordered items |
| **Orders** `/distributor/orders` | The inbox. Open an order to see priced lines with item codes; for each item say Full, Less or Not available, give the delivery day and accept (with a message to the shop), or decline. Then mark dispatched and delivered, or move the day. Agree with or answer a problem the shop reported. Print an order. New orders appear on their own within 15 seconds |
| **Catalogue** `/distributor/catalogue` | Add items; change rates, pieces per carton and per box, and item codes; mark an item out of stock |
| **Payments** `/distributor/payments` | What each shop owes, highest first, with every entry; confirm or record a payment |
| **Shops** `/distributor/shops` | The shops that order from you and what each has ordered. Add a shop |
| **Settings** `/distributor/settings` | Business name and WhatsApp number |

### An order's life

`draft` → **sent** (the store says "भेज दो"; each distributor's lines become one order in that distributor's inbox) → **accepted**, in full or in part and with a delivery day → **dispatched** → **delivered** → **confirmed by the shop**, which checks what arrived. Only then is it owed for, and only for the good quantity; what is reported stays in question until the agency agrees. An order whose delivery day has passed is **late** on both sites. The distributor can **decline** a sent order instead, and the store can take back (**cancel**) a sent order until the distributor acts on it. Each step is a conditional update, so two clicks can never apply the same step twice.

The store hears of each step the distributor takes. While a store screen is open it re-checks every 15 seconds, and at once when the app comes back into view. An accept, dispatch, delivery or decline shows as a banner at the top, with the distributor's message when they accept or decline. It is said aloud unless the mic is listening, and the Orders and Dashboard screens refresh. The device keeps the statuses already told, so a step taken while the app was closed is told when it opens, and a step told in one tab is not told again in another.

A sent order keeps the rate and pack size of every line, so a later change in the catalogue never changes it. Orders from before that show their saved total, and mark item prices as today's.

The open order is the whole spoken list, and each line carries its distributor. Sending places each distributor's part in that distributor's inbox on their site, in one transaction; whatever is not sent ("सिर्फ Sharma को भेज दो") stays on the open order. The WhatsApp message with a PDF is not built.

### No sign-in

- There are no logins. The store site always works for the demo shop and both its distributors. The distributor site works for whichever distributor its picker chose (the `bko_distributor` cookie), Sharma Traders until another is picked. The fixed ids are in `domain/demo.ts`, which the seed loads, and `lib/auth/guard.ts` is the one place that decides this.
- Every route still asks the guard for its shop or distributor and reads only that one's data, so a real sign-in can come back in that file without changing the routes. The `accounts` table from the earlier logins is still in the database, unused.
- `proxy.ts` turns away a write to the API that comes from another website.

### API

Health: `GET /api/health`.

Store, under `/api/store` (everything is limited to the demo shop):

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
- `GET overview`, `GET activity`, `POST tts`, `POST match`
- `POST assistant` — what he said in, the helpers' answer out: what to say, what waits for a yes, which screen to open, what the order page should do (needs `ANTHROPIC_API_KEY`)
- `POST orders/:id/shortage` — what to do with goods an agency could not supply; `POST orders/:id/check` — what arrived
- `GET pending`, `POST pending`, `POST`, `PATCH` and `DELETE pending/:id`
- `GET monthly`, `PATCH monthly/:id` (one line), `POST monthly/:id` (approve, skip, bring back)
- `GET stock`, `POST stock`, `GET`, `POST` and `PATCH stock/:id` — items, counts, losses and prices
- `GET bills`, `POST bills/:id` (a return), `DELETE bills/:id` (cancel)
- `GET accounts?day=`, `GET reminders`, `POST reminders` (told), `PUT reminders` (types turned off)
- `GET payments`, `POST payments`, `POST payments/:id` (confirm, reject, correct); the distributor has the same

Distributor, under `/api/distributor` (limited to the distributor the picker chose):

- `GET overview`, `GET orders`, `GET orders/:id`
- `POST orders/:id/status { action, note? }` — accept (with `expected_date` and, for a part, `lines`), decline, dispatch or deliver
- `POST orders/:id/delivery` — move the delivery day, or agree with or answer a reported problem
- `GET catalogue`, `POST catalogue`, `PATCH catalogue/:id`
- `GET shops`, `POST shops` (adds a shop)
- `GET profile` (with every distributor, for the picker), `PATCH profile`

## Architecture

Bol ke Order is one Next.js application and one Postgres database. The same deployment serves both sites and their API. Three outside services do the specialised work: Sarvam turns speech into text and text into speech, Claude works out what was meant and turns a transcript into order lines, and Supabase holds the data and the audio.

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
  api --> claude["Claude<br/>what was meant, order lines"]
```

| Part | Where | What it does |
|---|---|---|
| Browser | `app/store`, `app/distributor`, `lib/client` | Draws the screens, records the voice and cuts it into clips, plays the app's speech. Holds no keys and never talks to the database or a vendor. |
| Gate | `proxy.ts` | Turns away a write to the API that comes from another website. There is no sign-in. |
| API | `app/api` | Every read and write. Each route takes the shop or distributor from `lib/auth/guard.ts`: today, the demo shop and the distributor the picker chose. |
| Domain | `domain/` | What is specific to kirana ordering: the order shape, the instructions to the model, the fixed spoken phrases, the catalogue. |
| Adapters | `lib/adapters` | One file per vendor job: `transcribe` and `speak` (Sarvam), `understand` and `parseOrder` (Claude), `sendPO` (WhatsApp, a stub). |
| Database | `supabase/migrations` | Postgres in Mumbai. Three functions matter most: `match_catalogue_many` finds catalogue candidates for a spoken phrase across the shop's distributors, `replace_order_lines` saves an order's lines in one transaction, and `send_draft` turns the open order into one sent order per distributor in one transaction. |
| Storage | Supabase Storage | Voice clips, and the app's spoken sentences cached by a hash of their text. |

The folder-by-folder map and the rules every route follows are at the end of this file: [Layout](#layout) and [Rules that hold everywhere](#rules-that-hold-everywhere).

### What happens when the shopkeeper speaks

1. **Record.** One tap opens the microphone; the app says nothing first, so he can start at once. The browser sends a clip each time the speaker pauses for 1.5 seconds (`lib/client/utteranceRecorder.ts`).
2. **Hear.** `POST /api/store/stt` passes the clip to Sarvam (`saaras:v4`, codemix mode) with up to 50 names to listen for and no language, so Sarvam guesses the language and says how sure it is. The guess is taken when it is one of the shop's languages (`shops.languages`, ticked on the Shop screen; all three unless changed) and at least 0.85 sure (`lib/stt/language.ts`). Otherwise the clip is heard again in the last language that passed, or before any has, the shop's starting language (`shops.language_code`): left to guess, Sarvam wrote some short Hindi clips in Punjabi script. The 0.85 is provisional, from 18 of the app's own clips; set it from recorded shop phrases. Each clip keeps its first guess, how sure it was and the language kept, and the Activity screen shows them. The route stores the clip and the transcript and returns the transcript. The names come from the catalogue (`domain/keyterms.ts`): what this shop orders first, then the names that cover the most items. Without them, "Parle-G" was heard as "Sparle जी" on real clips. A failed upload is retried once.
3. **Understand what he means.** `POST /api/store/assistant` sends the words to Claude (`domain/assistant.ts`, `lib/adapters/understand.ts`) with the open screen, the last few things said, the question or yes the app is waiting on, and the names of his agencies and stock. No command is fixed: the model says which helper and action the words mean and what was said about it, in one fixed shape. Code does the rest (`lib/assistant/actions.ts`): it looks up every price, count and amount, speaks in fixed sentences, and asks before anything is sent, sold, paid or thrown away. A customer's list and an order to an agency are different actions, and one can never become the other. On the order page the goods are read (step 4) at the same time, so an ordinary line is no slower. If Claude cannot be reached, the order page falls back to fixed lists of words ("बस", "भेज दो", "Maggi Gupta से मंगाओ", "वापस", …, in `domain/speech.ts`), and the buttons on every other screen still work; only customer bills need the voice.
4. **Read the goods.** Order lines go to `POST /api/store/parse`. The server cuts the transcript into product phrases, fetches up to five catalogue candidates for each from Postgres, one per product across the shop's distributors, and asks Claude for order lines and questions in a fixed shape. The model also sees each distributor's last order. Code then checks every value (`lib/parse/validate.ts`): a catalogue item must be one of the candidates offered, and anything doubtful becomes a question to the shopkeeper. A line the model understood but could not tie to a catalogue item gets a second lookup in code, by the product and pack it wrote; only a single clear match is taken.
5. **Route.** Code decides each line's distributor (`lib/orders/route.ts`), among those that have the product in stock: a product only one has goes to that one, a product both have goes to whoever supplied it last, and a product never ordered gets a question: "Maggi किससे मंगाएं: Sharma Traders या Gupta Agency?". A product no distributor can supply now, because no catalogue has it or everyone who has it marked it out of stock, is kept on the pending orders, and the app says so. When the usual distributor is out of stock and another has it, the app never switches by itself: it asks whether to take it from the other at its rate, keep it for later or leave it off. Repeating an order and sending one make the same check. That includes a line the model asked about when the catalogue has nothing close to its name (`askedButInNoCatalogue` in `lib/match/matcher.ts`). A corrected line keeps its distributor while that one has the product in stock, and a line is asked one question at a time.
6. **Save.** The browser merges the result into the draft and saves it with `PUT /api/store/orders/:id/lines`. A correction such as "5 नहीं 8" or "3 कर दो" replaces its line, "Maggi हटा दो" takes a line off, and a product said again while its line is still waiting on him replaces that line instead of adding a second one. The server re-checks and re-totals them, routes by the same rules any line that has neither a distributor nor a question, and replaces the lines in one transaction.
7. **Ask.** A line the app is unsure of carries a question, shown on screen and spoken (`POST /api/store/tts`, Sarvam `bulbul:v4-flash`). The answer comes by voice or tap, and teaches the app that shop's word for the item.
8. **Send.** Each distributor's lines become one `sent` order in that distributor's inbox, which re-checks every 15 seconds; anything not sent stays on the open order. Accept, dispatch and deliver are each a conditional update.

Each utterance records how long hearing and understanding took, shown on the store's Activity screen. The target is a line on screen within 3 seconds of speaking.

### Why it is built this way

The product sets the terms. The user is a shopkeeper on a phone, on patchy mobile data, speaking Hindi and English mixed, with customers waiting. A wrong pack or quantity costs real money. Every shop has its own names for products. Speech and language vendors change quickly in price and quality. The team is small.

- **One application, one database.** Both sites work on the same orders, so one codebase, one deploy and one transaction boundary keep them consistent. At about 20,000 lines there is nothing to gain from separate services. *Revisit when* one part needs to scale or ship on its own.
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

1. **Sign-in, with a phone number and a one-time code.** There is none today: anyone with the address uses the demo shop and either distributor (the picker only chooses whose site to show), can read what was said to the app on the Activity screen, and spends the speech and Claude credits. Every route already takes its shop or distributor from `lib/auth/guard.ts`, so sign-in comes back in that file and in `proxy.ts`.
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

Then open http://localhost:3000. The first build takes a few minutes. It opens on the front page, with a button into the shop's site and one into the distributor's; in either site, the button in the top-right corner opens the other. There is nothing to sign in to.

**What works without keys:** both sites, two distributors' catalogues (about 120 items each, 30 products in both), six months of past orders, the shop's demo stock, sales and payments, and everything that has a button: repeating and sending an order, partial accepts, delivery days and checks, payments, pending orders, the monthly draft, stock, the day's accounts and reminders on screen. Voice, and with it customer bills, needs two vendor keys, so the order screen names the keys that are not set and leaves the mic disabled.

**To switch voice on**, put the keys in a `.env` file next to `docker-compose.yml` and start again:

```
SARVAM_API_KEY=...
ANTHROPIC_API_KEY=...
```

Compose does not read `.env.local`. If your keys are already there for `npm run dev`, point Compose at that file instead of copying them:

```bash
docker compose --env-file .env.local up --build
```

Either way, only the two vendor keys reach the container. The database is still the local one.

**What runs:**

| Service | What it does |
|---|---|
| `app` | The production server on port 3000 (`Dockerfile`, Next.js standalone output) |
| `db` | Postgres with `supabase/migrations` and `supabase/seed.sql` applied on first start |
| `migrate` | Applies newer migrations to a database kept from an earlier version, then exits |
| `postgrest`, `gateway` | Serve the database the way Supabase's API does, so the app runs unchanged |
| `seed` | Loads the catalogue, the past orders and the shop's demo stock and sales, then exits |

The local copy has no Supabase Storage, so voice clips are not kept even with keys. The database lives in a Docker volume; to start again from scratch:

```bash
docker compose down -v
```

## Setup

1. Copy `.env.example` to `.env.local` and fill in `SARVAM_API_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY` and `ANTHROPIC_API_KEY`.
2. Create a Supabase project in Mumbai (`ap-south-1`), then run the files in `supabase/migrations/` in name order, followed by `supabase/seed.sql` (SQL editor, or `supabase db push` after `supabase link`).
3. Load the catalogue (safe to run again; it resets prices to the file's):

```bash
npm run seed:catalogue
```

4. Load six months of past orders with their payments, then the shop's stock and its customers' bills (made-up demo data; safe to run again):

```bash
npm run seed:orders
```

```bash
npm run seed:shop
```

5. Install and run:

```bash
npm install
```

```bash
npm run dev
```

Open `http://localhost:3000`: it opens on the shop's order page, and the button in the top-right corner switches to the distributor's. To watch both sides at once, open each in its own tab.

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

The Hindi and English voice is one line, `TTS_SPEAKER` in `domain/speech.ts`: `ishita_enhi_customer_expressive` on Sarvam's `bulbul:v4-flash`, chosen by ear on 29 Nov from samples of the app's own sentences (`voice-samples/29-nov/`, not committed), after the earlier `shubh_enhi_companion` sounded robotic. `TTS_TEMPERATURE` (0.8, above Sarvam's default 0.6) makes it livelier; lower is steadier. A reply is spoken sentence by sentence: every sentence is requested at once and played in turn, so the voice starts in about half a second even for a long readback, where the whole reply took 2 to 2.6 s. The spoken sentences are short and written as a person says them, because, by Sarvam's own guidance, that matters more than any setting; units are said as words ("70 ग्राम", "1 किलो"). While the app is speaking the mic is paused, so it does not transcribe its own voice.

Gujarati answers use `TTS_SPEAKER_GU`, taken from Sarvam's list of voices and **not yet chosen by ear**: listen to it, and change it if it sounds wrong.

The summary sentence is written by code, not by a model, so each distributor's item count and the total always match the saved order. So is the full reading for "पूरा सुनाओ": one sentence per saved line, sent to speech in pieces of at most 500 characters and played one after another. The words that mean "I'm done" (`बस`, `हो गया`, …), "read me everything", "send it", "send only this distributor's", "get it from that distributor" and "undo" are fixed lists in the same file, used when Claude cannot be reached.

## The catalogue

`domain/catalogue.csv` is a **draft** written for the demo: common kirana products with plausible packs. Its prices and case sizes are illustrative and not checked against any distributor's list. Replace it with a real export before a pilot. `box_size` is the pieces in a box, and `gupta_mrp` is Gupta Agency's rate where it differs. The last column says who stocks each product: `sharma`, `gupta` or both (`sharma|gupta`). Each distributor gets its own row of a product, with its own item code (`BKO-…` for Sharma Traders, `GUP-…` for Gupta Agency), and the rows of one product share a `product_key`, the code in the file. The `aliases` column holds spoken forms (`surf`, `tata नमक`, `parle-g छोटा`), separated by `|`; these do most of the matching work. The distributor can edit prices and add items on their site; reloading the file overwrites those edits.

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
lib/adapters/     one file per vendor job: transcribe, understand, parseOrder, speak, sendPO
lib/assistant/    the helpers: doing what was understood, and what they say
lib/stock/        the shop's stock and its customers' bills
lib/accounts/     the day's accounts
lib/drafts/       the monthly draft
lib/reminders/    the Notifier
lib/payments/     what is owed and paid, for both sites
lib/client/       mic capture, speech playback, waveform maths, the order-status watch, API helpers (browser only)
lib/match/        phrase splitting and the catalogue matcher
lib/stt/          upload checks and the hints for speech-to-text
docker/           the demo database, the API gateway and the server start script for Docker
lib/orders/       a shop's orders: routing lines to distributors, saving, totals, answers, life cycle
lib/shop/         the store's data          lib/distributor/      the distributor's data
lib/parse/        checks on model output, in code
proxy.ts          the origin check in front of the API
scripts/          seed scripts: catalogue, past orders, the shop's stock and sales
supabase/         migrations and seed.sql
tests/            unit and adapter contract tests
```

## Rules that hold everywhere

- Vendor keys live only in server environment variables. Nothing here may start with `NEXT_PUBLIC_`.
- Every route decides whose data to read from `lib/auth/guard.ts`, never from the request. Another shop's order is "not found", not "forbidden".
- Audio and transcripts are never written to runtime logs.
- Each vendor sits behind one adapter, so a fallback or a mock is a one-file swap.
- This repo uses Next.js 16; read `AGENTS.md` before changing framework-level code.
