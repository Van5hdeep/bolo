<p align="center">
  <img src="docs/logo.svg" alt="Bolo Register" width="320">
</p>

<p align="center">
  <b>Talk, and the register fills itself.</b><br>
  A voice-first antenatal care (ANC) register for ASHA workers, in 12 Indian languages.
</p>

<p align="center">
  <img alt="React" src="https://img.shields.io/badge/React-19-0b5754?logo=react&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-0b5754?logo=typescript&logoColor=white">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-8-0b5754?logo=vite&logoColor=white">
  <img alt="Tests" src="https://img.shields.io/badge/tests-289%20passing-f1b22e">
  <img alt="Runs without keys" src="https://img.shields.io/badge/runs%20with-no%20API%20keys-f1b22e">
</p>

---

## The problem

ASHA workers are the first point of care for pregnant women in rural India. After every home visit they
write the same details by hand: blood pressure, haemoglobin, TT doses, iron tablets, symptoms. The
paperwork is slow, hard to do in the local script, and errors get through. Danger signs such as high BP
or severe anaemia are easy to miss on paper, and a missed one can cost a life.

## What Bolo Register does

The worker opens a new visit and **speaks**, in Hindi, English or a mix of both. Bolo Register:

1. **Fills the form** from one dictation: name, ward, gestation month, BP, Hb, TT, IFA, weight, symptoms and more.
2. **Asks one short spoken question** for each required field still empty, and nothing else.
3. **Flags danger signs** (high BP, severe anaemia, bleeding, convulsions and others) with a clear
   referral banner, using plain, auditable rules.
4. **Reads the entry back** so she can correct it by voice ("no, BP was 120 by 80").
5. **Saves only when she presses Save.** Nothing is saved behind her back.

> *Bolo* means "speak" in Hindi.

## Highlights

- **Voice in, voice out.** Hold the mic to talk; replies are shown on screen and spoken aloud.
- **12 languages.** Hindi, English, Marathi, Bengali, Gujarati, Tamil, Telugu, Kannada, Malayalam,
  Punjabi, Assamese and Odia. The form and replies follow the chosen language, and the conversation
  follows the language she speaks.
- **No invented data.** A field she did not say stays empty. Numbers outside a valid range are rejected
  and asked again.
- **Danger rules are plain code**, never an LLM, so every referral can be traced to a rule
  ([`src/domain/dangerRules.ts`](src/domain/dangerRules.ts)). Raised BP with protein in the urine is
  flagged as possible pre-eclampsia.
- **Repairs mis-heard words**, and understands spoken numbers such as "one thirty by ninety" or Hindi
  number words.
- **Her own register.** Saved visits build a register of women, with repeat details carried over to
  the next visit, plus a dashboard of visits recorded, submitted, pending, referrals and high-risk women.
- **Runs with zero API keys.** Keys only upgrade the experience; see [Optional services](#optional-services).
- **Data stays on the phone.** Visits are stored in the browser's `localStorage`.

## Quick start

### With Docker (one command, no keys needed)

```bash
docker compose up --build
```

Open http://localhost:3000. The app starts without any keys or `.env` file; without keys it runs in
basic mode (Hindi and English, browser speech recognition, typed input). To turn on the optional
services, set `GNANI_API_KEY` and `GEMINI_API_KEY` in your shell or in a `.env` file next to
`docker-compose.yml` (see `.env.example`).

### Without Docker

You need Node.js 20.19 or newer.

```bash
git clone https://github.com/Van5hdeep/bolo.git
cd bolo
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173) in **Chrome**. Allow the microphone, hold the
mic button and talk, or use the keyboard icon to type instead.

Try saying:

> "Sunita Devi, ward 4, seventh month, BP 130 by 90, Hb not tested, TT 2 doses, iron tablets finished."

Hindi works too:

> "सुनीता देवी, वार्ड 4, सातवाँ महीना, बीपी 130 बटा 90, TT दोनों लग गए, आयरन की गोलियाँ खत्म हैं।"

### Other commands

| Command | What it does |
|---|---|
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build (with the `/api` routes) |
| `npm test` | Run the 289 unit tests with Vitest |
| `npm run translate` | Regenerate the machine-translated UI strings (needs `GEMINI_API_KEY`) |

## Optional services

With no keys, Bolo Register uses the browser's own speech recognition and voices (Hindi and English)
and its built-in rule-based parser. Add keys to unlock more. Copy `.env.example` to `.env` and fill in
what you have:

| Variable | Unlocks |
|---|---|
| `GNANI_API_KEY` | Server speech-to-text for 10 Indian languages plus English with language auto-detect, and a natural Indian female voice. The key needs the STT and TTS scopes. |
| `GEMINI_API_KEY` | Understands speech in any of the 12 languages, including Assamese and Odia, by translating to English for the parser, and reads extra fields directly. Also used by `npm run translate`. |

Keys stay on the server and are never sent to the browser. `.env` is git-ignored. On Vercel, set the
same names as environment variables.

## How it works

```
 speech ─► speech-to-text ─► extractor ─► merge into visit ─► danger rules ─► next question
 (browser or Gnani)         (parser + optional Gemini)                         │
                                                                               ▼
                          saved visits ◄── Save button ◄── read-back ◄── all required fields filled
```

The conversation engine is pure TypeScript with no React, so the same logic runs for typed and spoken
input and is easy to test.

```
api/        Vercel serverless functions (health, stt, tts, extract, translate)
server/     Shared server logic: Gnani and Gemini clients, route handlers, dev-server adapter
src/
  components/   Chat panel, live record panel, mic button, saved visits, dashboard
  engine/       Parser, extractor, conversation state machine, repair, language detection
  domain/       Schema and ranges, danger rules, register, stats
  data/         Prompts, glossary, number words, translations for 10 more languages
  voice/        Speech-to-text and text-to-speech adapters
  store/        Saved visits and language, on localStorage
tests/      Vitest suites
submission/ Pitch deck (PDF and PPTX)
```

## Tech stack

React 19, TypeScript, Vite, plain CSS, Vitest, IBM Plex fonts. Optional server routes run as Vercel
functions and as middleware in `npm run dev`. Speech services are Gnani Vachana (speech-to-text and
text-to-speech) and Google Gemini (understanding).

## Status and limits

This is a prototype built for India Runs on Voice (Scaler × Wispr Flow), Round 2, around one visit type,
the ANC home visit.

- Not yet: login, integration with government systems, newborn and immunisation visits, month-end report export.
- The translations for the ten languages other than Hindi and English are machine-generated. A
  native-speaking health worker should review them before field use.
- Danger rules are decision support for the worker, not a substitute for clinical judgement.

## Pitch deck

The problem, users, dependencies and launch plan are in
[`submission/Bolo-Register-Pitch-Deck.pdf`](submission/Bolo-Register-Pitch-Deck.pdf).

## Author

Built by [Vanshdeep](https://github.com/Van5hdeep).
