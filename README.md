<p align="center">
  <img src="docs/logo.svg" alt="Bolo Register" width="300">
</p>

<h3 align="center">Speak the visit. The register fills itself.</h3>

<p align="center">
  A voice-first antenatal care register for ASHA workers, with a live view for the ANM.<br>
  Hindi, English or both in one sentence. Works offline. Runs with no API keys.
</p>

<p align="center">
  <img alt="React" src="https://img.shields.io/badge/React-19-0b5754?logo=react&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-0b5754?logo=typescript&logoColor=white">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-8-0b5754?logo=vite&logoColor=white">
  <img alt="Tests" src="https://img.shields.io/badge/tests-654%20passing-f1b22e">
  <img alt="Languages" src="https://img.shields.io/badge/languages-12-f1b22e">
  <img alt="No keys needed" src="https://img.shields.io/badge/runs%20with-no%20API%20keys-f1b22e">
</p>

<p align="center">
  <img alt="Finalist" src="https://img.shields.io/badge/FINALIST-India%20Runs%20on%20Voice-0041ca?style=for-the-badge">
</p>

<p align="center">
  <sub>One of 500 teams chosen from 100,000+ applications (0.5%), at the hackathon by</sub><br><br>
  <a href="https://www.scaler.com/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/scaler-logo-white.svg">
      <img alt="Scaler" src="docs/scaler-logo.svg" height="32">
    </picture>
  </a>
  &nbsp;&nbsp;<b>×</b>&nbsp;&nbsp;
  <a href="https://wisprflow.ai/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/wispr-flow-logo-white.svg">
      <img alt="Wispr Flow" src="docs/wispr-flow-logo.svg" height="32">
    </picture>
  </a>
</p>

<p align="center">
  <a href="#try-it-in-two-minutes">Try it</a> ·
  <a href="#what-it-does">What it does</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#status-and-limits">Limits</a>
</p>

---

## Why this exists

ASHA workers are often the first health contact a pregnant woman has. After every home visit they write the
same details twice: first on paper, then into portals. It is slow, hard to do in Devanagari, and a danger
sign such as high blood pressure is easy to miss. Late registration and records that do not match follow.

**Bolo** means "speak" in Hindi. The worker speaks; the form fills; the danger signs are flagged on the
spot; the ANM sees it within seconds.

## Try it in two minutes

```bash
git clone https://github.com/Van5hdeep/bolo.git
cd bolo
npm install
npm run dev
```

Open **http://localhost:5173/?view=demo** in Chrome. You get the ASHA's phone beside the ANM's register.

| Who | ID | PIN |
|---|---|---|
| ASHA Kavita Kumari | `1101` | `1234` |
| ASHA Rekha Yadav | `1102` | `4321` |
| ANM Meena Sharma | `2001` | `2468` |

These are demo accounts for fictional people. Log in on the phone, press **Hold to speak**, and say:

> "Sunita Devi, ward 4, seventh month, BP 130 by 90, Hb not tested, TT 2 doses, iron tablets finished."

or in Hindi:

> "सुनीता देवी, वार्ड 4, सातवाँ महीना, बीपी 130 बटा 90, TT दोनों लग गए, आयरन की गोलियाँ खत्म हैं।"

No microphone? Type it in the message box instead. Watch the record fill, the BP flagged as high, and the
visit appear on the ANM side. Click the phone's network icon (or press **N**) to go offline and back.

## What it does

### For the ASHA worker

- **One dictation fills the form.** Name, ward, month, BP, Hb, Td, iron tablets, weight, symptoms and more.
  It asks one short spoken question for each required field still empty, and nothing else.
- **Danger signs are flagged by plain rules**, never by an AI model. Every referral traces to a line in
  [`src/domain/dangerRules.ts`](src/domain/dangerRules.ts). Raised BP with protein in the urine is flagged
  as possible pre-eclampsia.
- **She stays in control.** The entry is read back, she can correct it by voice ("no, BP was 120 by 80"),
  and nothing is saved until she presses Save. A field she did not say stays empty.
- **Emergency mode.** A danger sign, or the words "emergency", "SOS" or "madad", brings up one card:
  108 and 102 call buttons, what to say on the call, the ANM notified (or queued with SMS text when
  offline), and step-by-step status by voice or tap. Voice never closes an emergency without a tap.
- **Her own register.** A Logbook of her women with High risk, Emergency, Note and Due filters and a
  timeline for each. A dashboard of visits, referrals and high-risk women.
- **Works with a weak network.** Visits are saved on the phone first and sent when a connection returns.

### For the ANM

- **Visits arrive live**, with emergencies as cards she can acknowledge, and a table of women, including
  those with no visit yet.
- **Verify or send back.** Mark a visit Verified, or Sent back with a note that reaches the ASHA's bell.
  It is a check after the fact, never a gate.
- **Rate the ASHA's care** after an emergency is closed: stars and one spoken line.
- **Visit checks.** Flags, a compare box, and Keep latest or Keep earlier (set aside, never deleted).

### Language

Twelve languages: Hindi, English, Marathi, Bengali, Gujarati, Tamil, Telugu, Kannada, Malayalam, Punjabi,
Assamese and Odia. The form and replies follow the chosen language; the conversation follows the language
she speaks. Spoken numbers work, including "one thirty by ninety" and Hindi number words.

## How it works

```mermaid
flowchart LR
  A[Speech] --> B[Speech to text<br/>browser or Gnani]
  B --> C[Extractor<br/>rules + optional Gemini]
  C --> D[Merge into visit]
  D --> E[Danger rules]
  E --> F[Next question]
  F --> G[Read back]
  G --> H[Save]
  H --> I[(Phone<br/>IndexedDB)]
  I -->|sync queue| J[(Register<br/>file or Supabase)]
  J --> K[ANM view]
```

The conversation engine is plain TypeScript with no React, so typed and spoken input run the same logic and
are easy to test.

```
api/          Vercel functions: health, stt, tts, extract, translate, sync, registry, anm, sos
server/       Shared server logic: Gnani and Gemini clients, route handlers, the ANM register
src/
  components/   Chat, record panel, mic, logbook, dashboard, SOS card, ANM view, demo stage
  engine/       Parser, extractor, conversation state machine, repair, language detection
  domain/       Schema and ranges, danger rules, register, verification, stats
  data/         Prompts, glossary, number words, translations, demo users
  voice/        Speech-to-text and text-to-speech adapters
  store/        Offline storage (IndexedDB) and the sync queue
scripts/      Seed data for the demo, register live check, translation, Supabase SQL
tests/        Vitest suites
plans/        The build plans, one per piece of work
submission/   Pitch deck (PDF and PPTX)
```

## Quick start

You need Node.js 20.19 or newer. Without keys the app uses the browser's own speech recognition and voices
(Hindi and English) and its built-in parser.

| Command | What it does |
|---|---|
| `npm run dev` | Start the app with the API routes |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm test` | Run the 654 tests with Vitest |
| `node scripts/seed-demo.ts` | Reset the demo register to four clean women for ANM `2001` |
| `npm run translate` | Regenerate machine-translated UI strings (needs `GEMINI_API_KEY`) |

With Docker, the same app starts in one command:

```bash
docker compose up --build   # then open http://localhost:3000
```

### Optional services

Copy `.env.example` to `.env` and fill in what you have. Keys stay on the server and are never sent to the
browser. `.env` is git-ignored. On Vercel, set the same names as environment variables.

| Variable | Unlocks |
|---|---|
| `GNANI_API_KEY` | Server speech-to-text for 10 Indian languages plus English with language detect, and a natural Indian voice. Needs the STT and TTS scopes. |
| `GEMINI_API_KEY` | Understands speech in all 12 languages, including Assamese and Odia, and reads extra fields directly. Also powers `npm run translate`. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` | Keeps the ANM register in hosted Postgres instead of a file on this machine. Create the table with [`scripts/registry.sql`](scripts/registry.sql). |

Remove the Supabase lines and restart: the register falls back to `.data/registry.json`.

### Deploying on Vercel

The `api/` folder runs as Vercel functions. [`vercel.json`](vercel.json) bundles `server/` and `src/domain/`
into them, which the functions import. Add the variables above in the project settings and redeploy.

## Tech stack

React 19, TypeScript, Vite, plain CSS, Vitest, IBM Plex fonts. Offline storage in IndexedDB. Speech by
Gnani Vachana (speech-to-text and text-to-speech); understanding by Google Gemini; register in Supabase or
a local file. Both Gnani and Gemini are optional.

## Status and limits

A prototype built for India Runs on Voice (Scaler × Wispr Flow) around one visit type, the antenatal home
visit. Built in the open: each piece of work has its plan in [`plans/`](plans/).

- **Not yet:** a real-phone Hindi test, an edit screen for saved visits, newborn and immunisation visits,
  month-end report export, and a link to government systems.
- **Demo only:** the demo never dials 108 or 102. The "108 tracking" card is simulated and labelled DEMO.
- **Translations** for the ten languages other than Hindi and English are machine-generated. A
  native-speaking health worker should review them before field use.
- **Login** is for demo accounts. A real deployment would register each ASHA and ANM and check the first
  login online.
- **Danger rules** are decision support for the worker, not a substitute for clinical judgement.

## Pitch deck

The problem, users, dependencies and launch plan are in
[`submission/Bolo-Register-Pitch-Deck.pdf`](submission/Bolo-Register-Pitch-Deck.pdf).

## Author

Built by [Vanshdeep](https://github.com/Van5hdeep).
