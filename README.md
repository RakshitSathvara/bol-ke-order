# Bol ke Order

A kirana owner speaks a stock-take in Hinglish; the app turns it into a purchase order for the distributor. The Build Spec and Project Plan (`.docx`) in this folder describe the original hackathon scope; this README describes what is built, which now goes beyond them (real logins and a distributor site).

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
| **Order बोलिये** `/store/order` | Speak the order. A waveform shows your voice as you speak and the app's voice as it answers. Lines appear with catalogue matches and an estimated total; questions are spoken and can be answered by voice or tap. "बस" reads the order back; "हाँ, भेज दो" sends it |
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
- `POST parse` — `{ order_id, utterance_id }` in, `{ lines, clarifications }` out (needs `ANTHROPIC_API_KEY`)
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

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
npm test
```

The build fails if a required environment variable is missing.

### The phrase set

`tests/phrases.json` holds 30 Hinglish phrases with the lines each should produce. Every change to `domain/prompts.ts`, the model or a threshold is judged against it, and it must stay at 27 of 30 or better. It calls the real model (about 30 short requests), so it is not part of `npm test` or CI:

```bash
npm run eval
```

To compare models, set `PARSE_MODEL` for that run, for example `PARSE_MODEL=claude-haiku-5-5 npm run eval`.

Results on 21 Nov 2026, from a laptop, five calls at a time. "Time" is matching plus parsing.

| Setting | Passed | Median time | Slowest |
|---|---|---|---|
| `claude-sonnet-5-5` with catalogue (current) | 30 of 30 | 2.5 s | 3.4 s |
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

The summary sentence is written by code, not by a model, so the item count and total always match the saved order. The words that mean "I'm done" (`बस`, `हो गया`, …) are a fixed list in the same file.

## The catalogue

`domain/catalogue.csv` is a **draft** written for the demo: common kirana products with plausible packs. Its prices and case sizes are illustrative and not checked against any distributor's list. Replace it with a real export before a pilot. The `aliases` column holds spoken forms (`surf`, `tata नमक`, `parle-g छोटा`), separated by `|`; these do most of the matching work. The distributor can edit prices and add items on their site; reloading the file overwrites those edits.

Words belong to a shop. The names that come with the catalogue are shared by every shop; a word a shop adds, or teaches by answering a question, counts only for that shop and outranks the shared names. The phrase set runs without a shop, so it never sees them. `npm run seed:catalogue -- --forget-learned` deletes every shop's own words.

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
