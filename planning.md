# Bolo Register: build plan (Round 2 prototype)

> **LATEST PLAN: Plan 2**
>
> Rules for whoever executes this file:
> 1. When asked to "execute the latest plan", run **only** the plan named on the line above. Do not start the next one.
> 2. When it is done and its "Done when" checks pass, mark it `DONE` in the status table, move the **LATEST PLAN** line to the next plan, commit, and push to `origin main`.
> 3. If a plan cannot finish, mark it `PARTIAL`, write what is left under that plan, and leave the pointer where it is.
> 4. Never commit API keys. The repo must install and run with no keys at all.
> 5. Read sections 1 to 9 once before the first plan. They are the spec. Sections 10 onward are the plans.

| Plan | What it delivers | Status | Est. time |
|---|---|---|---|
| Plan 1 | Project setup, UI, visit form, conversation engine, typed input, tests | DONE | 2 h |
| Plan 2 | Voice in and out (browser speech), noise handling, read-back and confirm | PARTIAL | 1.5 h |
| Plan 3 | Optional AI upgrade: LLM extraction + Sarvam speech through a server, both key-optional | TODO | 1.5 h |
| Plan 4 | Saved visits screen, polish, Vercel deploy (live link), README | TODO | 1 h |
| Plan 5 | Submission pack: demo video script and pitch deck PDF | TODO | 1 h |

Cut line if time runs short: Plans 1, 2, 4 and 5 are required. Plan 3 is the upgrade and can be skipped; the app still works on the built-in parser.

---

## 1. Hackathon context

- Round 2 brief: "The main task in your product is done by speaking." Something people do today by typing, tapping or filling forms must work by voice. Pick one theme. We pick **Healthcare access** and extend our Round 1 idea.
- Submit once, by **30 Nov 2026, 11:59 pm IST**:
  1. Code on GitHub: public, and it must start without any secret keys.
  2. YouTube demo: public or unlisted, up to 3 minutes, showing the product working.
  3. Pitch deck PDF: the problem, the users, what it depends on, the launch plan.
  4. Live link: optional, small bonus if it works.
- Build hands-free with Wispr Flow where possible (dictate prompts to the coding agent).
- Repo: `https://github.com/Van5hdeep/bolo`, local path `C:\Vanshdeep\pers\bolo\bolo`, branch `main`.

## 2. What the prototype is (and is not)

One feature, working end to end: **an ASHA worker records an antenatal care (ANC) home visit by talking.**

She opens a new visit. The screen shows the visit form with empty fields. She speaks in Hindi, English or a mix. The app fills every field it heard, asks a short spoken question for each required field still empty, flags danger signs, reads the whole entry back, and saves it only after she says yes.

In scope:
- One visit type: ANC.
- Hindi (default) and English replies; input can mix both.
- Matching the spoken name to a seeded list of women.
- Danger-sign rules and a referral flag.
- Read-back and confirm, spoken corrections.
- A list of saved visits stored on the phone.

Out of scope (say so in the deck as "next"):
- Login, real government system integration, newborn and immunisation visits, month-end report PDF, full offline speech, other languages beyond Hindi and English.

## 3. Users and UI principles

- User: ASHA worker, low-cost Android phone, Chrome, patchy network, limited typing in Devanagari, prefers listening to reading.
- One screen does the job. Big mic button at the bottom, conversation above it, form card at the top.
- Large type (body 18px min, numbers 24px), high contrast, icons next to labels, minimal text.
- Every spoken reply also shows on screen as text.
- Works at 360px wide. No horizontal scroll.
- Colours: filled field = green tick, missing required field = amber dot, danger = red banner.
- A small "type instead" text box for judges or a noisy room (keeps the demo safe), hidden behind a keyboard icon.

Screen layout (mobile, top to bottom):

```
+----------------------------------+
| Bolo Register        [हिं | EN]   |  header + language toggle
+----------------------------------+
| Sunita Devi · Ward 4     [change]|  beneficiary chip
| Month      7      ✓              |
| BP         130/90 ✓   ⚠ high     |  form card (fields fill live)
| Hb         —      • needed       |
| TT doses   2      ✓              |
| IFA        finished ✓            |
| Symptoms   looks anaemic ✓       |
+----------------------------------+
| ⚠ BP high: refer to PHC today    |  danger banner (only if a rule fires)
+----------------------------------+
|  app: Hb ki jaanch hui? ...      |  conversation (scrolls)
|  her: nahi hui                   |
+----------------------------------+
|        (  🎤  hold to speak )     |  big mic button + ⌨ type icon
+----------------------------------+
```

Second screen: "Saved visits" list (name, date, month, BP, referral badge). Reached from a header icon.

## 4. Tech stack and repo layout

- Vite + React + TypeScript. Plain CSS (one `styles.css` with CSS variables). No UI library.
- Vitest for unit tests.
- Storage: `localStorage` (wrapped in try/catch) for saved visits.
- Speech in: browser Web Speech API (`webkitSpeechRecognition`, `lang: hi-IN`) by default; Sarvam STT through the server when a key is set (Plan 3).
- Speech out: browser `speechSynthesis` with a `hi-IN` voice; fall back to text-only if no voice exists.
- Server (Plan 3 only): Vercel serverless functions in `/api`, which hold keys. The client never sees a key.
- Deploy: Vercel, connected to the GitHub repo.

```
bolo/
  planning.md
  README.md
  .env.example            # SARVAM_API_KEY=, LLM_API_KEY=, LLM_PROVIDER=   (all optional)
  .gitignore              # node_modules, dist, .env, .vercel
  index.html
  package.json
  vite.config.ts
  api/                    # Plan 3
    extract.ts            # POST transcript -> fields JSON (LLM)
    stt.ts                # POST audio -> transcript (Sarvam)
    health.ts             # GET -> which optional services are configured
  src/
    main.tsx
    App.tsx
    styles.css
    data/
      beneficiaries.json  # ~20 fictional women, one village
      glossary.ts         # Hindi/English/romanized words -> field values
      numbers.ts          # Hindi number words -> integers
      prompts.ts          # all reply templates, hi + en
    domain/
      types.ts            # Visit, Field, Beneficiary, EngineState
      schema.ts           # field list, required flags, validators, ranges
      dangerRules.ts      # pure functions, no LLM
      matchBeneficiary.ts # fuzzy name + ward match
    engine/
      parser.ts           # rule-based transcript -> partial Visit
      extractor.ts        # chooses parser or /api/extract
      conversation.ts     # state machine: what to ask next, read-back, confirm
    voice/
      stt.ts              # Web Speech adapter + server adapter
      tts.ts              # speechSynthesis wrapper
    store/
      visits.ts           # save/load/list on localStorage
    components/
      Header.tsx
      BeneficiaryChip.tsx
      VisitForm.tsx
      DangerBanner.tsx
      Conversation.tsx
      MicButton.tsx
      TypeBox.tsx
      SavedVisits.tsx
  tests/
    parser.test.ts
    numbers.test.ts
    dangerRules.test.ts
    matchBeneficiary.test.ts
    conversation.test.ts
```

## 5. Data schema (ANC visit)

| Field | Type | Required | Notes |
|---|---|---|---|
| beneficiaryId | string | yes | from match against `beneficiaries.json` |
| visitDate | ISO date | auto | today |
| gestationMonth | int 1 to 9 | yes | "seventh month", "saatwa mahina", "7 mahina" |
| bpSystolic | int 70 to 220 | yes | |
| bpDiastolic | int 40 to 140 | yes | "130 by 90", "130/90", "130 over 90", "एक सौ तीस बटा नब्बे" |
| hbTested | boolean | yes | "not done" is a valid answer |
| hb | number 3 to 18 g/dL | if tested | |
| ttDoses | enum 0, 1, 2, booster | yes | "dono" = 2 |
| ifaStatus | enum has_tablets, finished, not_given | yes | "goli khatam" = finished |
| weightKg | number 30 to 120 | no | |
| symptoms | list of enum | no | bleeding, swelling, severe_headache, blurred_vision, convulsions, fever, reduced_fetal_movement, looks_anaemic, none |
| notes | string | no | anything else she said |
| referral | { needed: boolean, reasons: string[] } | auto | set by danger rules |
| source | { field: 'speech' \| 'typed' \| 'llm' \| 'parser', confidence: number } per field | auto | for the read-back logic |

Rules for every extractor (parser or LLM):
- A field she did not say stays `null`. Never guess a number.
- Values outside the ranges above are rejected and that field is asked again.
- New info overwrites old info only for the fields it mentions (this is how corrections work).

## 6. Conversation engine (state machine)

States: `IDLE → LISTENING → PROCESSING → (MATCHING) → ASKING(field) → CONFIRMING → SAVED`

1. **New visit.** Clear form. Say the greeting asking for the woman's name and what happened in the visit.
2. **Each utterance** goes through `extract(transcript)` and is merged into the form (only non-null fields).
3. **Matching.** If the name is not matched yet, run `matchBeneficiary(name, ward)`.
   - One good match (score ≥ 0.8): set it.
   - Two or more close matches: ask "which one", reading names with ward or husband's name. Accept "first/second" or the name.
   - No match: ask her to repeat the name. After 2 tries, allow "new woman" and keep the spoken name.
4. **Danger check** after every merge (section 7). If a rule fires, speak the warning once and show the red banner; set `referral`.
5. **Next question.** Pick the first required field still empty, in this order: month, BP, Hb, TT, IFA. Ask one short question for that field only. Her answer goes through the same extractor, but with a hint of the field expected, so a bare "120 by 80" or "nahi" fills the right field.
6. **Read-back** when all required fields are filled. Read every field in one or two sentences, numbers clearly. Ask "Is this correct? Say yes or no."
7. **Confirm.**
   - Yes words: haan, ha, ji, sahi, theek, yes, correct, ok → save, say "saved", go back to IDLE.
   - No + a correction ("nahi, BP 120 by 80 tha") → merge only that field, read back again.
   - No without a correction → ask "what should I change?"
8. **Global commands** in any state: "repeat" (say the last line again), "cancel / band karo" (discard visit after confirm), "skip" on optional fields.
9. Engine is pure TypeScript with no React: `step(state, event) → { state, say: string, ui: patch }`. This makes it testable and lets the same engine run with typed or spoken input.

## 7. Danger rules (plain code, never the LLM)

| Rule | Condition | Reason text |
|---|---|---|
| High BP | systolic ≥ 140 OR diastolic ≥ 90 | "BP high" |
| Very high BP | systolic ≥ 160 OR diastolic ≥ 110 | "BP very high, urgent" |
| Severe anaemia | hbTested and hb < 7 | "Hb very low" |
| Anaemia | hbTested and 7 ≤ hb < 11 | info only, no referral |
| Danger symptom | symptoms include bleeding, convulsions, severe_headache, blurred_vision, reduced_fetal_movement | that symptom |

Any rule except "Anaemia" sets `referral.needed = true` and the warning says to send her to the PHC today. Test sentence 130/90 must fire High BP (diastolic 90).

## 8. Understanding speech: parser, LLM, noise, accents, mixed language

### 8a. Rule-based parser (always available, no keys)
- Normalise: lowercase, strip punctuation except `/`, convert Devanagari digits to ASCII, transliterate common Devanagari words to a match key (keep a small table, do not try full transliteration).
- Numbers: digits, plus Hindi number words 0 to 100 in Devanagari and romanized (`numbers.ts`), plus "sau" composition ("ek sau tees" = 130), plus English words.
- BP: patterns `N by N`, `N/N`, `N over N`, `N bata N`, `N baata N`, `BP N N`.
- Month: ordinal words (pehla, doosra, teesra, chautha, paanchva, chhatha, saatva, aathva, nauva; first to ninth) or `N mahina/month`.
- TT: "dono/both/2" near "TT/tika/teeka/injection"; "ek/1/first"; "booster".
- IFA: "IFA/iron/aayaran/goli" + "khatam/finished/nahi hai" → finished; "hai/de diya/mil gaya" → has_tablets.
- Hb: "Hb/hemoglobin/khoon" + number (one decimal allowed) → hb; "jaanch nahi/not done/nahi hua" → hbTested false.
- Symptoms: glossary lists (e.g. khoon ki kami/kamzori/pale → looks_anaemic; khoon aana/bleeding; sujan/swelling; sir dard tez/severe headache; dhundhla/blurred vision; daura/jhatke/fits; bachcha kam hil raha/reduced movement).
- Name + ward: text before the first comma or before "ward"; `ward N`.
- Each match records a confidence (exact pattern 0.9, glossary 0.7).

### 8b. LLM extraction (Plan 3, only when `LLM_API_KEY` is set)
- `/api/extract` receives `{ transcript, expectedField?, language }` and returns the schema JSON using the provider's structured-output / JSON-schema mode.
- Instructions: fill only fields explicitly said, null otherwise, never invent numbers, keep the woman's name as spoken, list symptoms from the enum only.
- The client validates the result against ranges in `schema.ts`. On any error or timeout (4 s), fall back to the parser. The parser also runs on every utterance and fills gaps the LLM left.
- Provider is chosen with `LLM_PROVIDER` (decided in section 11). Look up the provider's current model id in its docs at build time; do not hardcode from memory.

### 8c. Noise
- Push-to-talk: listen only while the mic button is held (also support tap-to-start, tap-to-stop for accessibility).
- When recording audio for Sarvam: `getUserMedia({ audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true } })`.
- Drop empty or very short results (under 2 characters) and say "I didn't hear that, please hold the button and speak again."
- Low confidence (Web Speech `confidence` < 0.5, or a field from glossary only): ask about that one field instead of restarting the whole visit.
- BP and Hb: if their confidence < 0.8, confirm that number separately before the full read-back.
- Show live interim text while she speaks, so she can see it is listening.

### 8d. Accents, dialects and mixed language
- Recognition language `hi-IN` handles Hindi with English words mixed in. English toggle uses `en-IN`.
- The parser glossary holds Hindi, romanized Hindi, Bhojpuri/Magahi variants that are easy to add (e.g. saatwa/satwan, khatam/khalas), and English. Glossary is a plain data file so health staff can add words.
- Names: fuzzy match (normalised Levenshtein + phonetic key that merges common Indian spelling variants: v/w, sh/s, ee/i, aa/a, dropping trailing a/h) against the list; ward breaks ties.
- Replies come from `prompts.ts` in the language selected in the header; numbers in replies are spoken as digits so TTS reads them clearly.

## 9. What the app says (templates in `prompts.ts`)

Keep every reply short, one thing at a time. Hindi shown; English versions sit next to them in the same file.

| Key | Hindi |
|---|---|
| greet | नमस्ते! किस महिला की जाँच की? नाम, वार्ड और जाँच में क्या मिला, बताइए। |
| ask.gestationMonth | कौन सा महीना चल रहा है? |
| ask.bp | BP कितना था? |
| ask.hb | खून की जाँच (Hb) हुई? हुई तो कितना आया? |
| ask.tt | TT के कितने टीके लग चुके हैं? |
| ask.ifa | आयरन की गोलियाँ हैं या खत्म हो गईं? |
| ask.whichWoman | इस नाम की दो महिलाएँ हैं: {a} या {b}? |
| notHeard | ठीक से सुनाई नहीं दिया। बटन दबाकर फिर से बोलिए। |
| recheckNumber | {field} {value} सुना। सही है? |
| danger | {reason}। आज ही PHC भेजिए। रेफ़रल लिख लिया है। |
| readback | मैंने लिखा: {summary}। सही है? हाँ या ना बोलिए। |
| askChange | क्या बदलना है? |
| saved | सेव हो गया। अगली जाँच के लिए माइक दबाइए। |

---

## 10. Plans

### Plan 1: Setup, UI, form, engine with typed input (status: DONE)

Goal: the full conversation works with typed text, with no voice yet. This is the core and must be solid.

Steps:
1. Scaffold Vite React TS in the repo root (`npm create vite@latest . -- --template react-ts`), keep `planning.md`. Add Vitest. Add `.gitignore`, `.env.example` (all keys optional, empty).
2. Write `domain/types.ts`, `domain/schema.ts` exactly as section 5.
3. Write `data/beneficiaries.json`: 20 fictional women in one village, wards 1 to 6, each with id, name, husband's name, ward, age, LMP month. Include two similar names on purpose (e.g. Sunita Devi in ward 4 and Sunita Kumari in ward 2) to demo the "which one" question.
4. Write `data/numbers.ts`, `data/glossary.ts`, `data/prompts.ts` (section 8a and 9, Hindi + English).
5. Write `engine/parser.ts`, `domain/dangerRules.ts`, `domain/matchBeneficiary.ts`.
6. Write `engine/conversation.ts` as the pure state machine in section 6, and `engine/extractor.ts` that calls the parser only (LLM hook left as a stub for Plan 3).
7. Build the UI components in section 4 using the layout in section 3. Input for now is `TypeBox` (always visible in this plan). Spoken replies are shown as text bubbles only.
8. Store saved visits with `store/visits.ts`.
9. Tests (Vitest):
   - numbers: "ek sau tees" = 130, "नब्बे" = 90, "130" = 130.
   - parser on the test sentence (romanized and Devanagari versions) gives month 7, BP 130/90, TT 2, IFA finished, symptom looks_anaemic, name Sunita Devi, ward 4, Hb null.
   - danger: 130/90 fires High BP; 120/80 fires nothing; Hb 6.5 fires severe anaemia.
   - match: "sunita devi ward 4" picks the ward 4 Sunita; "sunita" alone returns two candidates.
   - conversation: test sentence → asks Hb → "nahi hui" → read-back → "nahi, BP 120 by 80" → read-back shows 120/80 and danger cleared → "haan" → saved.
10. `npm run build` and `npm test` pass. Commit "Plan 1: core visit flow with typed input" and push.

Test sentence (romanized): `Sunita Devi, ward 4, saatwa mahina, BP 130 by 90, TT dono lag gaye, IFA ki goli khatam, khoon ki kami lag rahi hai`
Test sentence (Devanagari): `सुनीता देवी, वार्ड 4, सातवां महीना, बीपी 130 बाई 90, टीटी दोनों लग गए, आयरन की गोली खत्म, खून की कमी लग रही है`

Done when: typing the test sentence then answering the questions completes and saves a visit in the browser, all tests pass, code is pushed.

### Plan 2: Voice in and out (status: PARTIAL)

Goal: the same flow works by speaking on Chrome (desktop and Android).

Steps:
1. `voice/stt.ts`: Web Speech adapter with `lang` from the header toggle (`hi-IN` / `en-IN`), `interimResults: true`, `maxAlternatives: 3`, returns `{ text, confidence, alternatives }`. Pick the alternative the parser extracts the most fields from.
2. `MicButton.tsx`: hold to talk (pointer down/up), tap mode fallback, pulsing ring while listening, shows interim text. Disabled while the app is speaking, so it does not hear itself.
3. `voice/tts.ts`: `speechSynthesis` with the best `hi-IN` voice (or `en-IN`), rate 0.95. Queue replies. If no voice exists, show text only and a small notice.
4. Wire noise handling from section 8c (short result, low confidence, number re-check).
5. If the browser has no Web Speech support (Firefox, some iOS), show a clear message and keep `TypeBox` working.
6. Move `TypeBox` behind the keyboard icon.
7. Manual test on a phone: Chrome on Android over the local network (`npm run dev -- --host`) or after deploy. Record in this file which phrases worked and which failed, and add failing words to the glossary.
8. Commit "Plan 2: voice input and spoken replies" and push.

Done when: speaking the test sentence on Chrome fills the form, the app speaks its questions and read-back, "haan" saves the visit.

**Plan 2 status: PARTIAL. Steps 1 to 6 are built; step 7 (real-phone test) is not done.**

Built and checked:
- `voice/stt.ts`: Web Speech adapter (`hi-IN` / `en-IN`, interim results, 3 alternatives). Hold-to-talk keeps listening across pauses by restarting the browser session and joining the parts; a quick tap switches to tap mode (a pause ends it). `pickBestAlternative` chooses the reading the parser can use most.
- `voice/tts.ts`: picks the best `hi-IN` / `en-IN` voice (Hindi never falls back to an English voice), rate 0.95, queue, cancel. No voice: text only plus a notice.
- `MicButton`: hold or tap, pulsing red ring, live "Heard:" line, disabled while the app speaks or thinks. Space / Enter toggles it for keyboard users. A sound on/off button and the keyboard icon (type box hidden until tapped) sit beside it.
- Noise handling: empty or one-character result gives "did not hear"; a middling browser confidence (under 0.5) re-asks ordinary fields; BP and Hb (parser x speech confidence under 0.8) are read back for a spoken check before the full read-back.
- No Web Speech (Firefox, some iOS): mic is disabled with a message and the type box opens by default.
- 105 unit tests pass (a fake recognizer covers restart, tap mode, no-speech, blocked mic, abort). In the browser, a stand-in recognizer drove the real mic button through the full flow in Hindi and English, and speechSynthesis was called with an English voice at rate 0.95.

Left to do (needs a person with a phone):
1. Open the app in Chrome on an Android phone (`npm run dev -- --host`, or after deploy) and speak the test sentence in Hindi. The Chrome pane used for development has no real microphone or Hindi voice.
2. Record below which phrases were heard correctly and which were not, and add the failing words to `src/data/glossary.ts`.
3. Check that the first reply is spoken: Chrome only allows speech after a tap, so the opening greeting on page load is text only; replies after the first mic press are spoken.
4. Check on the phone that a Hindi voice exists (Android Settings, Text-to-speech output). Without one the app shows the notice and stays text only.

Phrases that worked / failed on a real phone: _not tested yet_

### Plan 3: Optional AI upgrade through a server (status: TODO)

Goal: better understanding of free speech and dialects when keys exist; identical behaviour when they do not.

Steps:
1. Add `api/health.ts` returning `{ llm: boolean, sarvam: boolean }` from env vars. Client reads it at start and shows a small "AI on / basic mode" label.
2. `api/extract.ts`: LLM call per section 8b with JSON schema output, 4 s timeout. Merge rule: LLM values first, then parser fills remaining nulls; client validates ranges.
3. `api/stt.ts`: accepts a short webm/wav clip, calls Sarvam speech-to-text (model `saaras:v3`, language Hindi, code-mixed), returns the transcript. Client records with `MediaRecorder` and the noise constraints in 8c when `sarvam: true`; otherwise uses Web Speech.
4. Never expose keys to the client. Check that `npm run dev` with no `.env` still works fully in basic mode.
5. Local dev for `/api`: use `vercel dev`, or a tiny Vite proxy to a Node handler. Pick whichever runs first try.
6. Commit "Plan 3: optional LLM extraction and Sarvam speech" and push.

Done when: with keys, a messy sentence (wrong order, filler words, dialect words) fills correctly; without keys, everything from Plans 1 and 2 still works.

### Plan 4: Saved visits, polish, deploy, README (status: TODO)

Steps:
1. `SavedVisits.tsx`: list with name, date, month, BP, Hb, referral badge; tap opens a read-only card; "clear demo data" button.
2. Polish: loading and error states, focus states, 360px check, colours from section 3, favicon, page title "Bolo Register".
3. Deploy on Vercel from the GitHub repo. Add keys (if any) as Vercel env vars, never in the repo. Confirm the live link works on an Android phone.
4. README: one-paragraph problem, screenshot or GIF, how to run (`npm install`, `npm run dev`), optional keys table, how voice works, danger rules, tests, live link, "built hands-free with Wispr Flow".
5. Commit "Plan 4: saved visits, polish, deploy" and push. Make sure the repo is public.

Done when: live link works on a phone, repo is public, fresh clone runs with `npm install && npm run dev` and no `.env`.

### Plan 5: Submission pack (status: TODO)

Steps:
1. `submission/demo-script.md`: a timed 3-minute script.
   - 0:00 to 0:20: the problem in one line (ASHAs record each visit twice; 10 lakh workers).
   - 0:20 to 2:15: live phone screen recording: new visit, speak the test sentence, form fills, BP warning, Hb question answered by voice, read-back, correction by voice, "haan", saved list.
   - 2:15 to 2:40: mixed-language and noisy-room moment (TV in background).
   - 2:40 to 3:00: what is next and the live link.
2. `submission/deck.md` in Marp format, exported with `npx @marp-team/marp-cli submission/deck.md --pdf`. Slides: title; problem (double entry, Bihar uploads gap, lost incentives); users (ASHAs, ANMs, pregnant women); demo screenshots; how it works (speech → extraction → rules → read-back); noise, accents, mixed language; what it depends on (speech service, Chrome, state acceptance of records, phone + data); launch plan (pilot: 50 ASHAs, one block, 3 months; targets: 90% same-day entries, 95% field match on ANM spot checks, half the time on records; then district, then state API integration); risks; team.
3. Commit "Plan 5: submission pack" and push.
4. Hand-off checklist for the human: record the video, upload to YouTube (unlisted), export the deck PDF, submit GitHub link + YouTube link + PDF + live link once, before 11:59 pm.

Done when: script and deck PDF exist in `submission/`, pushed.

---

## 11. Decisions needed from the owner (fill in before Plan 3)

| Question | Answer |
|---|---|
| LLM provider and key available (Gemini, Claude, OpenAI, or none) | _pending_ |
| Sarvam API key (signup gives ₹100 free credit) or browser speech only | _pending_ |
| Vercel account linked to GitHub for the live link | _pending_ |
| Second reply language besides Hindi (English assumed) | _pending_ |
| Team member names for the deck | _pending_ |

## 12. Risks and fallbacks

| Risk | Fallback |
|---|---|
| Web Speech `hi-IN` weak on dialect words | Glossary additions in Plan 2 step 7; Sarvam in Plan 3; TypeBox for the demo |
| No Hindi TTS voice on a device | Text bubbles always shown; English voice fallback |
| LLM slow or down during demo | 4 s timeout, parser fallback, works in basic mode |
| Running out of time | Skip Plan 3; Plans 1, 2, 4, 5 are enough to submit |
| Keys leaked to GitHub | `.env` in `.gitignore`, keys only in Vercel env vars, check `git status` before each push |

## 13. Change log

- 30 Nov: plan written. Latest plan set to Plan 1.
- 30 Nov: Whole form in one go, and mis-heard words, on request. Dictating the full form in one breath only filled the name and month because (a) the rule parser did not read "one forty over ninety", pulse, "age is twenty four", previous caesarean, number of pregnancies or children, and (b) the Gemini free tier was rate limited or out of quota, which the app hid. Now: a repair step (`src/engine/repair.ts`) turns near-misses of long medical words and known recogniser confusions into the word meant ("T-seron" or "c section" to caesarean, "hemoglobine" to haemoglobin, "bee pee" to BP, "one forty over ninety" to 140 over 90) before the parser reads it, and never touches names; the parser also reads pulse, age with "is", previous caesarean, gravida and para; Gemini is told the text is speech-recognition output and to read garbled medical words by context (never to change numbers, names or dates); symptom lists from the parser and from Gemini are added together; Gemini calls try three models (3.1-flash-lite, 3.7-flash, 3.8-flash), skip a model while it is out of quota, and wait up to 9 s; a Hindi message makes one Gemini call instead of two; and when Gemini was asked and could not answer, the screen says "The AI helper is busy, so only the basic details were filled in". Checked live: one long English and Hindi dictation filled 19 fields in about 6 seconds. FINDING: on the free tier gemini-3.7-flash and 3.8-flash are limited to about 20 requests a day each, so in practice only 3.1-flash-lite is left, with a per-minute limit; a billed key removes this.
- 30 Nov: Name ran on into the next field ("Sunita Yadav mobile number 9876543210" was stored as a name with "Mobile Number" in it). The name now stops at words that start another field or join a sentence (mobile, phone, number, age, husband, and, her, and the Hindi equivalents). A name split by a comma in the transcript ("Sunita, Yadav") still keeps only the first part.
- 30 Nov: Save and name fixes on request. (1) A visit is saved only by pressing the Save button. Saying "yes" at the read-back no longer saves it: the app reads the record back and says to press Save (the read-back has no yes/no buttons now). (2) A name said as "patient ka naam Sita Devi hai" or "the patient name is Sita Devi" is taken from after the word for "name"; words like "patient", "yeh toh" are never part of a name, and "patient name" alone (no real name) is not stored, so the app asks for the name again. (3) Saved visits can be deleted, from the list or the detail panel, after one confirmation. Deleting is permanent and removes her from the register if it was her only visit.
- 30 Nov: Form language split from conversation language, on request. The language chosen in the top bar (English by default) is the language of the form and screens and never changes by itself; names and the free-text note are written into the record in it (Hindi and Marathi names by rule, e.g. सुनीता देवी becomes Sunita Devi; other scripts and notes through Gemini; unchanged if Gemini is unavailable). Only the conversation (replies and spoken voice) follows the language she speaks, switched off with "Talk back in the language I speak" in the language menu. A sentence that mixes languages is answered in the one with the most words (words in other scripts count for their script, known Latin words for English or Hinglish, names, numbers and BP/Hb/TT count for nothing; a tie goes to what Gnani or Gemini heard, then to the language already in use). Only English is supported as a form language for names and notes so far.
- 30 Nov: Voice and language fixes on request. (1) Hold to talk only: the microphone is open exactly while the button is held and nothing ends it early (the tap-to-start mode with its 1.6 s silence cut-off and the 28 s limit are gone). A recording longer than Gnani's 30 s limit is cut at pauses into pieces of at most 25 s, sent one after another and joined; checked live with a 46 s recording, the whole text came back. A tap shorter than 0.4 s shows a hint to hold the button. Text sent to the AI routes may now be up to 4000 characters (was 700) so long answers still reach it. (2) English is the default language (it was Hindi); replies still follow the language she speaks (Auto), and her choice is kept on the device. (3) The language list is now a translate-icon menu in the top bar instead of a plain dropdown. 232 tests pass.
- 30 Nov: Owner feedback round (after Plan 2), all done except as noted:
  - **No invented data.** The 20 fictional sample women in `beneficiaries.json` (with made-up husbands, ages and last-period dates) are gone. The app starts with an empty register. A woman exists only because the worker recorded her; her details are only what was said or typed (the latest value from her saved visits, labelled "From last visit"). Old demo visits in localStorage (key v1) are deleted on load; the store key is now v2.
  - **Detailed record**, based on ANC register / MCP card / RCH register fields (see sources below): about her (age, husband, mobile, last period date with weeks and expected delivery date worked out only if the LMP was said, gravida, para, previous caesarean), checks (month, BP, pulse, weight, Hb, urine protein/sugar, baby movement), TT, iron, calcium, symptoms and danger signs, birth plan (place, transport, JSY/PMMVY), counselling given, referral, next visit, notes. Required to save: the woman, month, BP, Hb, TT, IFA; everything else is optional. The app asks "anything else to add?" once before the read-back. High-risk markers (age under 18 or over 35, previous caesarean, anaemia, danger signs) and a pre-eclampsia flag (high BP with protein in urine) are plain code, never the LLM.
  - **Save button** (same rules as saying yes at the read-back). Saved visits go to the Saved screen (list + detail), and a new visit can be opened straight away. Visits have a status, Saved or Submitted. "Submit to ANM" only marks a visit submitted on this device: nothing is sent anywhere. The screen says so.
  - **Dashboard**: visits recorded / submitted / waiting this month, referrals, submission rate, women in the register, high-risk women, women with 4+ ANC visits, first visit in first trimester, last 7 days, women needing attention, upcoming and overdue follow-ups.
  - **Replies in the language she speaks** (Hindi, English, Hinglish, Marathi, Bengali, Assamese, Odia, Gujarati, Punjabi, Tamil, Telugu, Kannada, Malayalam). Auto mode follows the language detected by Gnani speech recognition, by Gemini, or by the script she typed; a language can also be picked by hand. A single word never switches the language. UI and spoken strings for the 10 languages other than Hindi and English are machine translated by Gemini (`npm run translate`, files in `src/data/translations/`) and MUST be reviewed by native speakers, especially the danger-sign warnings, before field use.
  - **Understanding other languages** needs the Gemini key. Order of trust: the rule-based parser on what she said, then the parser on Gemini's English translation of it, then Gemini's direct reading for fields the parser does not cover. When values disagree the parser wins (Gemini once read a BP as a weight). Without a Gemini key only Hindi and English are understood.
  - **Voice limits.** Gnani speech recognition and voices cover hi, en, mr, bn, gu, pa, ta, te, kn, ml. It does NOT cover Assamese or Odia: those work as typed text (with Gemini) and text replies, no Gnani voice.
  - Gemini free tier: 429 quota errors appear quickly (each message makes one or two calls); the app falls back to the rule-based parser. gemini-2.5-flash is no longer available to new keys; the default is gemini-3.1-flash-lite with gemini-3.8-flash as backup.
  - Sources for the form fields: MCP card (nhm.gov.in MCP_Card_English_version.pdf), RCH register manual for ANMs (upnrhm.gov.in), NHSRC ANC register resource, Dakshata LR register format (LMP/EDD, gravida, parity, previous LSCS), PMSMA high-risk tagging (pmsma.mohfw.gov.in), NHM ASHA incentives (registration in first trimester, full ANC, high-risk mobilisation).
- 30 Nov: Gnani key now has the TTS scope (owner enabled it). Verified against the live API: Timbre v3.0 voice Priyasharm returns audio for Hindi, English and mixed text, and the app plays it (reply fetched from /api/tts, played as an audio clip, mic locked while it speaks, no browser-voice notice). Not yet judged by ear. Supersedes the FINDING in the next entry.
- 30 Nov: Server speech added on request, using Gnani Vachana instead of Sarvam (the owner supplied a Gnani key). Routes in `server/` (shared by the Vite dev server and the Vercel functions in `api/`): GET /api/health, POST /api/stt (Prisma v3.0, Hindi+English code-mix, hint list of the women’s names), POST /api/tts (Timbre v3.0, female voice Priyasharm, falls back to v2.5 Nalini/Kaveri). The browser records audio, re-encodes it to 16 kHz WAV (Gnani rejects WebM) and sends it to /api/stt; it falls back to Chrome speech recognition only when the server has no key. This fixes the "Network problem" error, which was Chrome’s own speech service being unreachable. Env: `GNANI_API_KEY` in `.env` (git-ignored) locally and in Vercel project settings when deployed. FINDING: the supplied key is allowed for speech-to-text only; Gnani answers text-to-speech with 403 SCOPE_NOT_ALLOWED, so replies are currently spoken by the best female Hindi/English browser voice. Once the key has the TTS scope, no code change is needed. 134 tests pass.
- 30 Nov: UI rebuilt on request (before Plan 3): full-width web layout, conversation 30% left and live visit record 70% right (tabs on phones), plain message rows instead of chat bubbles, no emoji or icon glyphs, new logo (a Devanagari headline stroke with waveform strokes hanging from it) and favicon, IBM Plex Sans + Devanagari bundled via @fontsource, quick-reply buttons for the question being asked, fields flash as they fill. Engine, parser and voice code unchanged; 111 tests pass.
- 30 Nov: Plan 2 built, marked PARTIAL: everything except the real-phone test (step 7). Pointer stays on Plan 2 until that is done.
- 30 Nov: Plan 1 done (82 unit tests pass, `npm run build` passes, test sentence checked by hand in the browser at 360px). Latest plan set to Plan 2.
  - Notes for Plan 2: `MicButton` is a disabled placeholder; `App.tsx` passes `channel: 'typed'` to the engine, switch to `'speech'` and pass `speechConfidence` when voice lands. The engine already re-confirms BP/Hb when `confidence x speechConfidence` is under 0.8 and re-asks other fields under 0.5. `extractor.ts` is the hook point for Plan 3.
  - Vite 8 / Vitest 5 / React 19 are in use; the build script is `tsc --noEmit && vite build`.
