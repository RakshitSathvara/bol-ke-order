# Plan 01 — Repo skeleton and the voice-in slice

Written 14 Nov 2026, from the Build Spec (9 Nov) and the Project Plan (11 Nov).

## What to implement first, and why

**Build the repo skeleton, deployed on Vercel over HTTPS, and on top of it one working slice: speak Hinglish into an Android phone and see the transcript on screen, with the utterance and its timing saved.**

Reasons, all from the two documents:

- The Build Spec's pre-build checklist dates the skeleton **"by 14 Nov"**, which is today. The project folder holds only the two `.docx` files; there is no repo yet.
- The spec calls voice-to-lines the critical path: "nothing else can be tested until speech becomes lines on a screen." Speech-to-text is the first link, and the only one that needs a real phone, HTTPS and a microphone permission, so it carries the most unknowns.
- The "Pipeline ready" gate on **26 Nov** needs the 30-phrase test set at 27 of 30 and a round trip on two Android phones. Parsing, matching and speech-out all sit downstream of a transcript, so they can start in parallel only once this slice exists.
- Everything else in prep (parse, match, TTS, WhatsApp) plugs into the adapters, env schema, database and deploy pipeline this slice sets up.

## Done when

- [ ] A production URL on Vercel serves the app over HTTPS, with functions running in `bom1`.
- [ ] A missing environment variable fails the build, not the request.
- [ ] On two Android phones in Chrome: enter the passcode, tap the mic, say "Parle-G chhota do carton", and see code-mixed text (Devanagari plus Latin brand names) on screen.
- [ ] Each utterance writes a row to `utterances` with `transcript`, `duration_ms`, `stt_ms` and `sarvam_request_id`.
- [ ] A failed or timed-out transcription shows "phir se boliye" after one automatic retry.
- [ ] CI runs typecheck, lint and unit tests on every pull request.

## Out of this plan

Parsing (`/api/parse`), matching, text-to-speech, order screens, PDF and WhatsApp send, the 200-SKU catalogue, the 30-phrase test set, the latency page. Each gets its own plan after this one lands. Nothing from hardening (login, row-level security, webhook) is built here.

## What you need to set up first

These need your accounts, so they cannot be done from code:

| Service | Needed for this plan |
|---|---|
| GitHub | An empty repo; secret scanning on |
| Vercel | Hobby project linked to the repo |
| Supabase | **Dev** project created in Mumbai (`ap-south-1`); prod can wait until the first rehearsal |
| Sarvam | API key; account verified for the ₹100 credit |

Anthropic and Meta keys are not needed until the next plans.

## Steps

### 1. Scaffold the repo
- `create-next-app` with TypeScript, App Router, Tailwind, ESLint. Commit the lockfile.
- `git init`; `.gitignore` covers `.env*` (keep `.env.example`).
- `vercel.json` with `{ "regions": ["bom1"] }`.
- A web app manifest so the app can be added to the home screen. No service worker; offline mode is out of scope.

### 2. Folder layout
```
app/                 pages and app/api/ route handlers
domain/              everything kirana-specific: prompts, schema, seed (empty stubs for now)
lib/env.ts           typed env schema
lib/adapters/        transcribe.ts, parseOrder.ts, speak.ts, sendPO.ts
lib/db.ts            server-side Supabase client
supabase/            migrations/, seed.sql
tests/               unit and adapter contract tests
```
Each adapter exports one interface and one vendor implementation. Only `transcribe` is implemented now; the other three are interfaces with a mock, so later plans fill them in without touching callers.

### 3. Typed environment schema
- `lib/env.ts` validates with zod at build time: `SARVAM_API_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `DEMO_PASSCODE`. `ANTHROPIC_API_KEY` and the WhatsApp variables are declared optional until their plans.
- Mark the module server-only so no key can be imported into client code.
- `.env.example` lists every variable with no values.

### 4. Database
- One migration with the eight tables from the Build Spec's data model (`shops`, `distributors`, `catalogue_items`, `catalogue_aliases`, `orders`, `order_lines`, `utterances`, `po_documents`), UUID ids, `shop_id` on every shop-owned row, and the `pg_trgm` extension with the index on `catalogue_items.search_text`. Creating all eight now is cheap and avoids a second migration next week.
- Buckets `audio` and `po-pdfs`.
- A minimal `seed.sql`: one shop, one distributor, one draft order. The 200-SKU catalogue and the three past orders belong to the catalogue plan.
- Row-level security stays off, as the spec says for the hackathon.

### 5. Passcode gate and web baseline
- Middleware checks a passcode cookie on every page and API route; a small form sets it. Constant-time comparison.
- Headers: HSTS, a content security policy limited to our own origin, `Permissions-Policy: microphone=(self)`.
- An origin check on state-changing routes.

### 6. `/api/health`
Checks the database connection and that the Sarvam key is present. The scheduled daily check from the Project Plan is added later.

### 7. Mic capture on the client
- Tap to start; `MediaRecorder` producing WebM/Opus, mono.
- Cut an utterance at about 1.2 s of silence or at 25 s, whichever comes first (an `AnalyserNode` level check is enough).
- A visible "listening" ring while recording.
- Keep the last chunk in memory so a failed upload can retry once.

### 8. `POST /api/stt`
- Input: multipart `audio` and `order_id`. Reject anything over 1 MB or not audio. `export const maxDuration = 30`.
- Calls the `transcribe` adapter: Sarvam `/speech-to-text`, model `saaras:v4`, mode `codemix`, no `language_code`. `keyterms` is wired but empty until the catalogue exists.
- Uploads the clip to the `audio` bucket and inserts the `utterances` row with timings.
- Output, per the spec's contract: `{ transcript, language_code, language_probability, utterance_id }`.
- Maps vendor errors to plain client errors: 402 credit, 403 key, 422 audio, 429 rate limit. No audio or transcript in runtime logs.

### 9. Transcript screen
One page: the mic button, the ring, and a list of transcripts as they arrive. On error, one silent retry and then "phir se boliye".

### 10. Tests and CI
- Unit tests: env schema, upload validation, passcode check.
- Contract tests for the `transcribe` adapter against recorded Sarvam responses, including 402, 403, 422 and 429.
- A GitHub Action running typecheck, lint and tests on pull requests.

### 11. Deploy and test on phones
- Set environment variables in Vercel, deploy, confirm `bom1` on the deployment.
- Run the "Done when" list on two Android phones.
- Note `stt_ms` for ten utterances; the Project Plan's budget is about 1.2 s.

## To check while building

- **Sarvam request details.** The model name, `codemix` mode, `keyterms` and the 30-second REST cap come from the Build Spec. Confirm each against Sarvam's live API reference before writing the adapter.
- **WebM/Opus from Android Chrome.** The spec says Sarvam accepts it without transcoding. This is the first thing the phone test proves or disproves; if it fails, the fix is a different `MediaRecorder` mime type or a server-side transcode.
- **Audio retention.** The spec keeps clips for 7 days. This plan stores them but adds no deletion job; with fake demo data that is acceptable for now, and the job should be added before the build weekend.
- **Tap-to-talk or continuous listening** is an open team decision. This plan uses one tap to start and silence detection to cut utterances, which works for either answer.

## What comes next

1. `/api/parse` with the tool schema, plus the 30-phrase test set (the asset the spec says outlives the hackathon).
2. Catalogue CSV, aliases, seed and the trigram matcher.
3. `/api/tts` with the hash cache.
4. WhatsApp test: a PDF lands on a teammate's phone, including the 24-hour-window rule the spec flags as untested.
5. Latency page.
