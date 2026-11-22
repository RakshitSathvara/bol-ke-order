# Plan 02 — The 26 Nov gate and the build weekend

Written 22 Nov 2026, from the Build Spec (9 Nov), the Project Plan (11 Nov) and the code as it stands today. Plan 01 covered the skeleton and voice-in. This plan covers what is left between now and the end of the build weekend on 29 Nov.

## Where things stand

The build is ahead of the two documents in code and behind them in testing. Most of what the Build Spec schedules for the 48 hours already exists and is live at https://bol-ke-order.vercel.app. What has not happened is the part that needs phones, people and accounts.

| Asked for | Due | Status on 22 Nov |
|---|---|---|
| Skeleton live on Vercel over HTTPS, functions in Mumbai | 14 Nov | Done |
| Speech to text from an Android phone | 26 Nov | Built. 11 utterances are saved, with a median hearing time of 0.28 s. The device they came from is not recorded, so the two-phone test is unconfirmed |
| Parsing, with the phrase set at 27 of 30 | 26 Nov | Done: 30 of 30 on 21 Nov |
| Speech out with the hash cache, one voice agreed | 26 Nov | Built. The voice is `shubh_enhi_companion`; listen to it on a phone speaker before the gate |
| Catalogue of about 200 real SKUs; matcher under 50 ms | 26 Nov | 233 items and 712 aliases. The matcher took 10 ms on average and 15 ms at worst over 20 lookups, measured in the database on 22 Nov. The items and prices are a draft, not a real list |
| A PDF lands on a second phone by WhatsApp | 26 Nov | Not built: there is no PDF and no WhatsApp send |
| Latency page | 26 Nov | Done: the store's Activity screen |
| Wispr Flow dictation recordings, named by date | From the first day | Unknown. Only you can say |
| One dry run of the two-minute script | 26 Nov | Not done |
| Voice clips deleted after 7 days | Before the build weekend | Not built; clips are kept with no expiry |
| Live lines, spoken questions, delta, readback, "भेज दो" | Hours 16 to 28 | Built ahead of schedule |
| Replay fallback for a noisy room; cached parse | Demo | Not built |

## What to do first, and why

**Run the whole flow on two Android phones over mobile data.**

- It is the one item on the 26 Nov gate that code cannot tick.
- Every number we have comes from a laptop or from typed phrases. The phrase set uses clean, typed transcripts; a shop floor does not.
- Plan 01 named it as the first thing a phone proves or disproves: whether Android Chrome's clip is accepted as it is, and whether the microphone starts.
- What it finds decides the next three days: the pause length, the missing spoken names, and whether lines appear within 3 seconds on mobile data.

## Decisions to make by 24 Nov

1. **How the order reaches the distributor on stage.** The Build Spec's payoff is a PDF arriving on a second phone by WhatsApp, and its hour-38 gate depends on it. What is built is a distributor site, which shows the order within 15 seconds but does not make a phone buzz. *Recommended:* keep the site as the path that always works, and add the PDF and the WhatsApp message only if the Meta test number is set up and one test message has landed by 24 Nov. The 24-hour window is the one outside rule nobody has tested, and it needs your Meta account.
2. **One database or two.** The Project Plan wants a separate production project by the first rehearsal. Today the live site and the laptop share one, so a seed script run locally changes what the demo shows. *Recommended:* create the second project on 25 Nov, before the dry run. Once it exists, branch previews can be switched back on against the first one, as the Project Plan describes; until then they stay off.
3. **What the rules allow.** The Project Plan keeps kirana-specific work out of prep, and the Build Spec counts the 48 hours from the moment the brief is read. The app is already built. Check what the hackathon lets a team bring into the 48 hours, and what evidence of building with Wispr Flow it wants. If pre-built code is limited, decide now what gets rebuilt live.
4. **Still open from the Build Spec**, which asked for these by 20 Nov: a stretch language or none; whose phone plays the distributor; whether the mock ONDC line is shown on screen; roles for the weekend; the name.

## Done when: 26 Nov, "Pipeline ready"

- [ ] On two Android phones in Chrome, on mobile data: sign in, tap the mic, say "Parle-G छोटा दो carton", and see the matched line on screen.
- [ ] Ten utterances from those phones are on the Activity screen, with a median total (hearing plus understanding) under 3 seconds. Compare the two parts with the Project Plan's budget of 1.2 s and 1.5 s.
- [ ] The phrase set still passes at 27 of 30 or better after any change made this week (`npm run eval`).
- [ ] The app's voice is confirmed by ear on a phone speaker.
- [ ] Voice clips older than 7 days are deleted by a daily job.
- [ ] A daily check calls `/api/health` and reports a failure.
- [ ] One dry run of the two-minute demo script, end to end and timed.
- [ ] Sarvam and Anthropic balances are topped up.
- [ ] The Wispr Flow recordings are in one folder, named by date.
- [ ] If decision 1 says so: a PDF document message lands on a second phone from the WhatsApp test number.

## Done when: 27 to 29 Nov, the build

The Build Spec's four gates, with what each still needs.

| Hour | Gate | Already there | Left to do |
|---|---|---|---|
| 0 to 2 | Read the brief | The pipeline; everything kirana-specific in `domain/` | If the brief is not kirana ordering, re-point the prompt, schema, phrases and catalogue. The screens are kirana-specific too, so allow more than the two hours the Build Spec gives |
| 16 | Voice loop live | Built | Prove it on the phones with the brief's vocabulary; re-run the phrase set |
| 28 | Clarify and delta; scope freeze | Built | Tune thresholds on the day's recordings; freeze the feature list |
| 38 | The order on a second phone (the Build Spec says by WhatsApp) | The distributor site | Whatever decision 1 settles |
| 48 | Submit | Nothing yet | Two full rehearsals; recordings compiled; uploaded with an hour to spare |

The demo bar and the fallback rule, from the Build Spec:

- [ ] A 15-item spoken list gives at least 13 correct lines with no manual edits.
- [ ] First word to sent order takes under 60 seconds.
- [ ] The spoken summary is understood by someone who has not seen the screen.
- [ ] Every fallback used on stage is labelled as one.

## Out of this plan

The finale checklist, and everything in hardening and the pilot: rules for row-level security, per-shop quotas, the consent screen, phone enrolment with a one-time code, the order spreadsheet, and the WhatsApp reply webhook. The README's "Before going live" list covers the same ground.

## What you need to set up first

These need your accounts, phones or decisions, so they cannot be done from code.

| What | Needed for |
|---|---|
| Two Android phones with Chrome and mobile data | The phone test and every rehearsal |
| Sarvam and Anthropic top-ups | The gate. Sarvam answers 402, and Claude rejects calls, once the credit runs out |
| Wispr Flow and screen recording | The recordings the submission needs |
| Meta for Developers: an app with the WhatsApp product, a test number, up to 5 allow-listed phones, a Meta Business Account | Only if decision 1 adds WhatsApp |
| A second Supabase project in Mumbai (`ap-south-1`) | Only if decision 2 adds a production database |

## Steps

Each step says who does it: **You**, or **Code** for work done in the repo.

### 22 to 23 Nov

1. **Phone test (You).** Phone A signs in to the store site, phone B or a laptop to the distributor site. Speak five or six items the way you normally would, with one correction ("5 नहीं 8") and one price question, then "बस" and "हाँ, भेज दो". Accept the order on the other side. Bring back anything misheard or mismatched, together with what was actually said, and the times from Activity.
2. **Fix what the test finds (Code).** The likely places: the pause and level constants in `lib/client/utteranceRecorder.ts` (`SILENCE_MS`, `VOICE_THRESHOLD`), and missing spoken names in the `aliases` column of `domain/catalogue.csv`.
3. **Grow the phrase set (Code).** Add the real utterances from step 1 to `tests/phrases.json` with the lines they should produce, and re-run `npm run eval`. It must stay at 27 of 30 or better.
4. **Make decisions 1 to 3 (You).**

### 24 Nov

5. **Delete old voice clips (Code).** A daily job removes clips older than 7 days from the `audio` bucket and clears `utterances.audio_url`. Clips sit at `<order id>/<utterance id>`; the spoken-sentence cache under `tts/` is left alone. Run it as a Vercel cron calling a route that checks a secret, which means one new key on Vercel.
6. **Daily health check (Code).** A scheduled GitHub Action calls `/api/health` on the live site. It reads the database, so it should also keep a free Supabase project from pausing after a week idle, which the Project Plan warns about.
7. **PDF and WhatsApp (Code and You), only if decision 1 says so.** Build the PDF from saved rows, never from speech; store it in `po-pdfs`; make `lib/adapters/sendPO.ts` send it from the test number; write a `po_documents` row; show the mock ONDC reference on the sent order. Test the 24-hour window: have the distributor phone message the test number first, or register a one-line template.

### 25 Nov

8. **Second database (You and Code), only if decision 2 says so.** Create the project, then run the migrations and seed scripts against it. Put its URL and secret key into Vercel's Production settings; `npm run vercel:setup` cannot do this as written, because it copies `.env.local`, which holds the first project's values. To switch branch previews back on against the first project, give Vercel's Preview environment the keys and remove the `git` block from `vercel.json`.
9. **Fallbacks (Code).** A hidden long-press on the mic replays the rehearsal clips through the real pipeline, with a visible "replay" label. If Claude times out on a rehearsal sentence, serve the saved parse with a "cached" badge. The Build Spec's rule: never fake the live path silently.
10. **First dry run (You).** The two-minute script on two phones, timed. Count correct lines on a 15-item list.

### 26 Nov

11. **Gate check.** Tick the "Pipeline ready" list above. Top up both balances. From here, change code only to fix what a rehearsal breaks.

### 27 to 29 Nov

12. **The build.** Follow the table above. Nothing new starts after hour 28.

## To check while building

- **Android Chrome's audio.** The recorder already tries four formats. If Sarvam rejects the phone's clip, the fix is the next format in that list or a transcode on the server.
- **Three calls per utterance on mobile data.** The times we have are the server's own: hearing at 0.28 s (the 11 saved utterances) and understanding at 2.5 s (typed phrases, from a laptop). What the shopkeeper feels adds the 1.2-second pause before a clip is sent and a network round trip for each of the three calls, and the Activity screen shows neither. If lines feel slow, try Haiku for parsing first (1.3 s at the median and 29 of 30 in the last comparison, which ran without the catalogue and must be re-run with it), then merge the calls.
- **The pause before a clip is sent.** 1.2 seconds may be too short for someone thinking aloud in a shop. Tune it on recordings, not by ear.
- **The shared database.** Until decision 2 is acted on, `npm run seed:catalogue` and `npm run seed:orders` run from a laptop change the live site, and `--forget-learned` deletes every shop's own words.
- **Free-plan limits.** Supabase pauses a free project after a week idle, and Vercel keeps runtime logs for one hour.
- **Pushes that do not deploy.** Vercel only builds a commit authored as `RakshitSathvara`; see the README.

## How the build differs from the two documents

- **The distributor has a website** with an inbox, where the documents give them only a PDF on WhatsApp.
- **Real logins exist for both sides**, where the documents use a shared passcode until hardening.
- **Row-level security is switched on with no rules**, where the documents leave it off for the hackathon and add rules in hardening.
- **Routes live under `/api/store` and `/api/distributor`**, not directly under `/api`.
- **Branch previews are off**, where the Project Plan gives every branch one.
- **The phrase set is not part of CI**, where the Project Plan runs it on every pull request. It calls the real model on every run, so it is run by hand.
- **Kirana-specific screens were built before the brief**, where the Project Plan keeps them out of prep.

## What comes next

1. Plan 03, for the finale on 2 to 13 Dec if shortlisted: rehearsals on a second network, the deploy freeze, a database dump, and the Project Plan's finale checklist.
2. Hardening: the README's "Before going live" list together with the Project Plan's pilot-ready checklist.
