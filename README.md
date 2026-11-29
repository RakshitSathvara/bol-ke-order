# Bol ke Order

A kirana owner speaks a stock-take in Hinglish; the app turns it into a purchase order for the distributor. The Build Spec and Project Plan (`.docx`) in this folder describe the original hackathon scope; this README describes what is built, which now goes beyond them (real logins and a distributor site).

To run it on your own machine with one command and no keys, see [Run with Docker](#run-with-docker). New to the code? Read [Architecture](#architecture) first: how it is built, why, and what must change before it goes live.

## What works today

Two sites in one app, each with its own sign-in, its own pages and its own look.

| | Store site `/store` | Distributor site `/distributor` |
|---|---|---|
| Who | The kirana owner | The wholesale distributor |
| Sign in | `/store/login` | `/distributor/login` |
| Language | English first; Hindi from the switch | English first; Hindi from the switch |
| Accent | Green | Blue |

### Language

Both sites open in English. The `English | हिन्दी` switch (landing page, sign-in
pages, the sidebar, and the top bar on a phone) changes every screen and is
remembered on that device. Screen text lives in `lib/i18n/dictionary.ts`;
`tests/i18n.test.ts` fails if a string on screen has no translation.

The switch covers the screens only. The app still listens in Hindi and Hinglish,
and its spoken questions, order summary and price answers stay in Hindi.

A store login never opens the distributor site, and the other way round. Each site keeps its own session cookie, so one browser can be signed in to both at once, which is handy for a two-tab demo.

### Store site

| Screen | What it is for |
|---|---|
| **Home** `/store` | Today's order at a glance, this month's orders, recent orders, most-ordered items |
| **Order बोलिये** `/store/order` | Speak the order. A waveform shows your voice as you speak and the app's voice as it answers. Lines appear with catalogue matches and an estimated total; questions are spoken and can be answered by voice or tap. "Maggi हटा दो" takes a line off; "पूरा सुनाओ" reads every line; "बस" or "send it" reads the summary; "हाँ" or "भेज दो" after it sends the order |
| **Orders** `/store/orders` | Every order and where it stands with the distributor, with any message they wrote. Repeat a past order, or take back one the distributor has not acted on |
| **Catalogue** `/store/catalogue` | The distributor's items and prices (read only), and the words this shop uses for each item |
| **Activity** `/store/activity` | What was heard and how long hearing and understanding took |
| **दुकान** `/store/shop` | Shop details, change password, service status, sign out |

### Distributor site

| Screen | What it is for |
|---|---|
| **Dashboard** `/distributor` | New orders waiting, orders in progress, this month's value, most-ordered items |
| **Orders** `/distributor/orders` | The inbox. Open an order to see priced lines with item codes; accept (with a message to the shop) or decline, then mark dispatched and delivered. Print an order. New orders appear on their own within 15 seconds |
| **Catalogue** `/distributor/catalogue` | Add items; change prices, case sizes and item codes |
| **Shops** `/distributor/shops` | The shops that order from you. Add a shop and give it a login; set a new password when an owner is locked out |
| **Settings** `/distributor/settings` | Business name, WhatsApp number, change password, sign out |

### An order's life

`draft` → **sent** (the store says "भेज दो"; it lands in the distributor's inbox) → **accepted** → **dispatched** → **delivered**. The distributor can **decline** a sent order instead, and the store can take back (**cancel**) a sent order until the distributor acts on it. Each step is a conditional update, so two clicks can never apply the same step twice.

Sending an order now means placing it in the distributor's inbox on their site. The WhatsApp message with a PDF is not built.

### Logins

- Accounts live in the `accounts` table. Passwords are stored as scrypt hashes with a per-account salt, never as text.
- A session is a signed cookie that lasts 7 days. The gate (`proxy.ts`) checks it on every page and API call, and every route checks it again and uses it to decide which shop's or distributor's data to read.
- Five wrong passwords lock an account for 15 minutes. A wrong login ID and a wrong password give the same answer.
- A shop's login is created by its distributor (Shops → Add shop). Either side can change its own password.
- Not built: self-service "forgot password", and signing a device out remotely. Changing `SESSION_SECRET` signs everyone out.

### API

Sign-in: `POST /api/auth/login { role, login_id, password }`, `POST /api/auth/logout { role }`. Health: `GET /api/health`.

Store, under `/api/store` (needs a store session; everything is limited to that shop):

- `POST stt` — audio in, transcript out
- `POST parse` — `{ order_id, utterance_id }` in, `{ lines, clarifications, removes_line_indexes }` out (needs `ANTHROPIC_API_KEY`)
- `GET orders`, `POST orders` (the open draft), `GET orders/:id`
- `PUT orders/:id/lines` — replace a draft's lines; re-checked and re-totalled in code
- `POST orders/:id/resolve` — answer a line's question by voice or tap
- `POST orders/:id/ask` — answer a spoken price or carton-size question
- `POST orders/:id/summary` — the readback sentence
- `POST orders/:id/send` — place the order with the distributor
- `POST orders/:id/repeat`, `DELETE orders/:id` (take back a sent order)
- `GET catalogue`, `POST catalogue/:id/aliases`, `DELETE aliases/:id` — this shop's own words
- `GET shop`, `PATCH shop`, `POST account/password`
- `GET overview`, `GET activity`, `POST tts`, `POST match`

Distributor, under `/api/distributor` (needs a distributor session; limited to that distributor):

- `GET overview`, `GET orders`, `GET orders/:id`
- `POST orders/:id/status { action, note? }` — accept, decline, dispatch or deliver
- `GET catalogue`, `POST catalogue`, `PATCH catalogue/:id`
- `GET shops`, `POST shops` (adds a shop and its login), `POST shops/:id/password`
- `GET profile`, `PATCH profile`, `POST account/password`

## Architecture

Bol ke Order is one Next.js application and one Postgres database. The same deployment serves both sites and their API. Three outside services do the specialised work: Sarvam turns speech into text and text into speech, Claude turns a transcript into order lines, and Supabase holds the data and the audio.

```mermaid
flowchart LR
  subgraph device["Phone or laptop (browser)"]
    store["Store site<br/>microphone, order screen"]
    dist["Distributor site<br/>inbox, catalogue, shops"]
  end
  subgraph app["One Next.js app on Vercel, Mumbai"]
    gate["proxy.ts<br/>sign-in gate"]
    api["API routes<br/>app/api"]
  end
  store --> gate
  dist --> gate
  gate --> api
  api --> db[("Supabase Postgres<br/>orders, catalogue, accounts")]
  api --> files[("Supabase Storage<br/>voice clips, cached speech")]
  api --> sarvam["Sarvam<br/>speech to text, text to speech"]
  api --> claude["Claude<br/>transcript to order lines"]
```

| Part | Where | What it does |
|---|---|---|
| Browser | `app/store`, `app/distributor`, `lib/client` | Draws the screens, records the voice and cuts it into clips, plays the app's speech. Holds no keys and never talks to the database or a vendor. |
| Gate | `proxy.ts` | Checks the session cookie on every page and API call, and which site it is for. |
| API | `app/api` | Every read and write. Each route takes the shop or distributor from the session. |
| Domain | `domain/` | What is specific to kirana ordering: the order shape, the instructions to the model, the fixed spoken phrases, the catalogue. |
| Adapters | `lib/adapters` | One file per vendor job: `transcribe` and `speak` (Sarvam), `parseOrder` (Claude), `sendPO` (WhatsApp, a stub). |
| Database | `supabase/migrations` | Postgres in Mumbai. Two functions matter most: `match_catalogue` finds catalogue candidates for a spoken phrase, and `replace_order_lines` saves an order's lines in one transaction. |
| Storage | Supabase Storage | Voice clips, and the app's spoken sentences cached by a hash of their text. |

The folder-by-folder map and the rules every route follows are at the end of this file: [Layout](#layout) and [Rules that hold everywhere](#rules-that-hold-everywhere).

### What happens when the shopkeeper speaks

1. **Record.** One tap opens the microphone. The browser sends a clip each time the speaker pauses for 1.2 seconds (`lib/client/utteranceRecorder.ts`).
2. **Hear.** `POST /api/store/stt` passes the clip to Sarvam (`saaras:v4`, code-mixed Hindi and English) with the shop's language and up to 50 names to listen for, stores the clip and the transcript, and returns the transcript. The language is `shops.language_code`, Hindi unless changed; left to guess, Sarvam wrote some short clips in Punjabi script. The names come from the catalogue (`domain/keyterms.ts`): what this shop orders first, then the names that cover the most items. Without them, "Parle-G" was heard as "Sparle जी" on real clips. A failed upload is retried once.
3. **Fixed phrases first.** Code, not a model, handles words with a fixed meaning: "बस" reads the summary, "पूरा सुनाओ" reads every line and then the summary, and "हाँ" or "भेज दो" straight after either sends the order. "Send it" said before he has heard the order reads the summary first; only the bare command counts, because "Maggi 2 carton भेज दो" is an order line. A price or carton question is answered from the catalogue (`domain/speech.ts`, `lib/orders/price.ts`). If a question is open, the words are tried as its answer.
4. **Understand.** Anything else goes to `POST /api/store/parse`. The server cuts the transcript into product phrases, fetches up to five catalogue candidates for each from Postgres, and asks Claude for order lines and questions in a fixed shape. Code then checks every value (`lib/parse/validate.ts`): a catalogue item must be one of the candidates offered, and anything doubtful becomes a question to the shopkeeper. A line the model understood but could not tie to a catalogue item gets a second lookup in code, by the product and pack it wrote; only a single clear match is taken.
5. **Save.** The browser merges the result into the draft and saves it with `PUT /api/store/orders/:id/lines`. A correction such as "5 नहीं 8" replaces its line, "Maggi हटा दो" takes a line off, and a product said again while its line is still waiting on him replaces that line instead of adding a second one. The server re-checks and re-totals them and replaces the lines in one transaction.
6. **Ask.** A line the app is unsure of carries a question, shown on screen and spoken (`POST /api/store/tts`, Sarvam `bulbul:v4-flash`). The answer comes by voice or tap, and teaches the app that shop's word for the item.
7. **Send.** The order moves to `sent` and appears in the distributor's inbox, which re-checks every 15 seconds. Accept, dispatch and deliver are each a conditional update.

Each utterance records how long hearing and understanding took, shown on the store's Activity screen. The target is a line on screen within 3 seconds of speaking.

### Why it is built this way

The product sets the terms. The user is a shopkeeper on a phone, on patchy mobile data, speaking Hindi and English mixed, with customers waiting. A wrong pack or quantity costs real money. Every shop has its own names for products. Speech and language vendors change quickly in price and quality. The team is small.

- **One application, one database.** Both sites work on the same orders, so one codebase, one deploy and one transaction boundary keep them consistent. At about 11,000 lines there is nothing to gain from separate services. *Revisit when* one part needs to scale or ship on its own.
- **Turn-based voice, not a live call.** A shopkeeper dictates a list with pauses; it is not a conversation. Each clip is an ordinary HTTPS request, which survives a weak connection, costs only for the seconds spoken and runs on serverless hosting. A real-time voice stack needs a connection held open and a server to run, for no gain here. *Revisit when* the app must interrupt or talk over the speaker.
- **Code decides; the model only reads.** Claude does one job: turning messy spoken Hinglish into structured lines. Everything with a consequence is plain, tested code: sending, totals, prices, the readback sentence, an order's state. Model output is treated as untrusted input.
- **Matching happens in the database, before the model.** `match_catalogue` scores items by text similarity over names and spoken aliases. It is fast, cheap and explainable, and it improves by adding words, not by rewriting prompts. The model picks among at most five candidates per phrase and cannot invent an item.
- **Each shop teaches its own words.** A word a shop adds, or teaches by answering a question, counts only for that shop and outranks the shared names.
- **When unsure, ask.** Below 0.6 confidence the model must ask instead of guessing, and a line under 0.85 is accepted but flagged on screen. A question costs seconds; a wrong delivery costs a trip.
- **Vendors behind adapters.** Each vendor job is one file with a small interface, so a replacement or a test double is a one-file change.
- **Measured, not assumed.** Timings are stored per utterance, and a set of 30 phrases (`npm run eval`) decides every change to the prompt or the model.

Considered and not chosen: separate services for the two sites, a real-time voice agent, a model that takes actions itself, and letting the browser read the database directly.

### Before going live

The shape above is the one to keep. The parts below were built to demo standard and should change before real shops depend on the app, in this order. Reviewed on 22 Nov 2026.

1. **Run it like production.** The live site and every developer's laptop share one database today. Give production its own, with backups, and apply `supabase/migrations` through CI instead of by hand. Move to a paid hosting plan (Vercel's free plan is for non-commercial use) and add error alerts. Add per-shop limits on the speech and Claude routes, which have none, and decide how long voice clips are kept: each transcribed clip is stored today, with no expiry.
2. **One call per utterance, handled by the server.** Today the phone makes three calls in a row (`stt`, `parse`, then saving the lines) and merges the order itself (`applyParsed` runs in the browser). Each call adds delay and a place to fail halfway on a poor connection. One server call would be faster and would make the server the only authority on what an order contains.
3. **Sign in with a phone number and a one-time code.** Shopkeepers lose passwords, and the distributor has to reset each one. Sessions also cannot be ended: the cookie is valid for 7 days wherever it is, and changing a password does not sign other devices out.
4. **Enforce who-sees-what in the database.** Row-level security is switched on with no policies, and the server uses the secret key, which bypasses it. The only thing keeping one shop out of another's orders is each route's own filter (`storeScope`, `distributorScope`).

Two product decisions also shape the design:

- **One distributor per shop.** `shops.distributor_id` ties a shop to exactly one distributor. That fits a product sold to distributors as their own ordering app, and does not fit a shop that orders from several. It is the hardest thing to change later, so decide it first.
- **The distributor must have the page open.** New orders show up only because the inbox re-checks every 15 seconds. A live product has to push them out, by WhatsApp or a notification; `lib/adapters/sendPO.ts` is still a stub.

## Run with Docker

One command builds and starts the whole app with its own demo database. No keys and no `.env` file are needed.

```bash
docker compose up --build
```

Then open http://localhost:3000. The first build takes a few minutes.

| Site | Sign in at | Login ID | Password |
|---|---|---|---|
| Store | http://localhost:3000/store/login | `ramesh` | `ramesh-demo` |
| Distributor | http://localhost:3000/distributor/login | `distributor` | `distributor-demo` |

These logins exist only in the local Docker copy. The live site's passwords are different.

**What works without keys:** both sites, the 233-item catalogue, three past orders, repeating an order, changing quantities, sending an order to the distributor's inbox, and accepting, dispatching and delivering it. Voice needs two vendor keys, so the order screen says voice is off and leaves the mic disabled.

**To switch voice on**, put the keys in a `.env` file next to `docker-compose.yml` and start again:

```
SARVAM_API_KEY=...
ANTHROPIC_API_KEY=...
```

**What runs:**

| Service | What it does |
|---|---|
| `app` | The production server on port 3000 (`Dockerfile`, Next.js standalone output) |
| `db` | Postgres with `supabase/migrations` and `supabase/seed.sql` applied on first start |
| `postgrest`, `gateway` | Serve the database the way Supabase's API does, so the app runs unchanged |
| `seed` | Loads the catalogue, the past orders and the two demo logins, then exits |

The local copy has no Supabase Storage, so voice clips are not kept even with keys. The database lives in a Docker volume; to start again from scratch, or after adding a migration:

```bash
docker compose down -v
```

## Setup

1. Copy `.env.example` to `.env.local` and fill in `SARVAM_API_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `ANTHROPIC_API_KEY` and `SESSION_SECRET` (32+ random characters; the file shows a command that makes one).
2. Create a Supabase project in Mumbai (`ap-south-1`), then run the files in `supabase/migrations/` in name order, followed by `supabase/seed.sql` (SQL editor, or `supabase db push` after `supabase link`).
3. Load the catalogue (safe to run again; it resets prices to the file's):

```bash
npm run seed:catalogue
```

4. Load three past, delivered orders (made-up demo data; safe to run again):

```bash
npm run seed:orders
```

5. Create the two demo logins. Their IDs default to `ramesh` (store) and `distributor`; their passwords are generated and written into `.env.local` as `SEED_STORE_PASSWORD` and `SEED_DISTRIBUTOR_PASSWORD`. Running it again resets both passwords to what that file says.

```bash
npm run seed:accounts
```

6. Install and run:

```bash
npm install
```

```bash
npm run dev
```

Open `http://localhost:3000`. To demo both sides, open the store site in one tab and the distributor site in another.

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

`vercel:setup` copies the vendor keys to the project's Production environment and
gives production its own `SESSION_SECRET`. It does not copy the `SEED_*` demo
passwords. Run it again after changing a key. `npm run vercel:setup -- --check`
lists what it would send without sending anything, and `-- --deploy` deploys
straight after the setup.

To serve the two sites on separate domains later, point both domains at this one deployment and redirect each domain's `/` to `/store` or `/distributor`; the code already keeps the two apart by path and by cookie.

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

`tests/phrases.json` holds 41 Hinglish phrases with what each should produce: the lines, and any line it should take off. Every change to `domain/prompts.ts`, the model or a threshold is judged against it, and it must pass nine in ten or better (27 of the first 30; 37 of 41 today). It calls the real model once per phrase, so it is not part of `npm test` or CI:

```bash
npm run eval
```

To compare models, set `PARSE_MODEL` for that run, for example `PARSE_MODEL=claude-haiku-5-5 npm run eval`.

Results from a laptop, five calls at a time. "Time" is matching plus parsing. The first row is 23 Nov 2026, after removal by voice and re-said lines were added; the rest are 21 Nov, on the first 30 phrases.

| Setting | Passed | Median time | Slowest |
|---|---|---|---|
| `claude-sonnet-5-5` with catalogue (current) | 41 of 41 | 2.3 s | 4.2 s |
| `claude-sonnet-5-5` with catalogue | 30 of 30 | 2.5 s | 3.4 s |
| `claude-sonnet-5-5`, no catalogue | 30 of 30 | 2.1 s | 2.7 s |
| `claude-sonnet-5-5`, no catalogue, `PARSE_THINKING=between_tools` | 30 of 30 | 2.2 s | 3.4 s |
| `claude-haiku-5-5`, no catalogue | 29 of 30 | 1.3 s | 2.0 s |

The eval uses the real matcher when `.env.local` has the Supabase values; set `EVAL_NO_CATALOGUE=1` to skip it. The phrases are typed, clean transcripts. Grow the set from real recordings before trusting these numbers on a noisy shop floor.

## Design

Colours, shadows and the font are tokens in `app/globals.css`; light and dark are decided there once, so components carry no dark-mode classes of their own. `components/ui.tsx` holds the building blocks (button, card, pill, stat, field) and `components/icons.tsx` the icons. The font is Hind, drawn for interfaces in both Devanagari and Latin, and self-hosted by `next/font` at build time.

Screens fetch their data from the API after loading, so every page is a static shell. Lists that sit beside a detail panel use container queries, so they lay out by their own width and not the screen's.

## Waveforms

`components/Waveform.tsx` draws on a canvas, in three modes:

- **Listening:** bars scroll right to left from the microphone's level, sampled about 22 times a second.
- **Speaking:** the app's own sentence is decoded once to get its shape, drawn in grey, and filled in as playback moves through it.
- **Idle:** a quiet baseline.

Playback stays a plain audio element; the decode is only for drawing, so a failure there never stops the speech.

## Speech

The voice is one line, `TTS_SPEAKER` in `domain/speech.ts`. Listen to the files in `voice-samples/` (not committed) and pick one. While the app is speaking the mic is paused, so it does not transcribe its own voice.

The summary sentence is written by code, not by a model, so the item count and total always match the saved order. So is the full reading for "पूरा सुनाओ": one sentence per saved line, sent to speech in pieces of at most 500 characters and played one after another. The words that mean "I'm done" (`बस`, `हो गया`, …), "read me everything" and "send it" are fixed lists in the same file.

## The catalogue

`domain/catalogue.csv` is a **draft** written for the demo: common kirana products with plausible packs. Its prices and case sizes are illustrative and not checked against any distributor's list. Replace it with a real export before a pilot. The `aliases` column holds spoken forms (`surf`, `tata नमक`, `parle-g छोटा`), separated by `|`; these do most of the matching work. The distributor can edit prices and add items on their site; reloading the file overwrites those edits.

Words belong to a shop. The names that come with the catalogue are shared by every shop; a word a shop adds, or teaches by answering a question, counts only for that shop and outranks the shared names. The phrase set runs without a shop, so it never sees them. `npm run seed:catalogue -- --forget-learned` deletes every shop's own words.

The catalogue also feeds speech-to-text: up to 50 of its brand and product names go with every clip as hints (`lib/stt/hints.ts`), kept in memory for ten minutes per shop, so a new item is heard correctly within that time.

Matching is a Postgres function, `match_catalogue`, using trigram similarity over each item's text and aliases. `lib/match/phrases.ts` first cuts the transcript into product phrases and drops order counts.

## Layout

```
app/page.tsx      the front door: choose a site
app/store/        the store site: login/ and (app)/ with its screens
app/distributor/  the distributor site: login/ and (app)/ with its screens
app/api/auth/     sign in and out
app/api/store/    the store's API          app/api/distributor/  the distributor's API
components/       site frame (PortalShell), waveform, icons, UI building blocks
domain/           everything kirana-specific (order schema, parse prompt, speech, catalogue)
lib/auth/         password hashing, sessions, access rules, the per-route guard
lib/adapters/     one file per vendor: transcribe, parseOrder, speak, sendPO
lib/client/       mic capture, speech playback, waveform maths, API helpers (browser only)
lib/match/        phrase splitting and the catalogue matcher
lib/stt/          upload checks and the hints for speech-to-text
docker/           the demo database, the API gateway and the server start script for Docker
lib/orders/       a shop's orders: saving lines, totals, answers, life cycle
lib/shop/         the store's data          lib/distributor/      the distributor's data
lib/parse/        checks on model output, in code
proxy.ts          the gate: which path needs which login, and the origin check
scripts/          seed scripts: catalogue, past orders, demo logins
supabase/         migrations and seed.sql
tests/            unit and adapter contract tests
```

## Rules that hold everywhere

- Vendor keys live only in server environment variables. Nothing here may start with `NEXT_PUBLIC_`.
- Every route decides whose data to read from the session, never from the request. Another shop's order is "not found", not "forbidden".
- Audio and transcripts are never written to runtime logs.
- Each vendor sits behind one adapter, so a fallback or a mock is a one-file swap.
- This repo uses Next.js 16; read `AGENTS.md` before changing framework-level code.
