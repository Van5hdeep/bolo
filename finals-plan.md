# Bolo Register: finals plan (13 Dec 2026, 24 h on campus)

Research done 9–11 Dec 2026. **Solo build. The demo runs on the laptop. The phone is used only for the
emergency call.** Sources are at the end. Anything marked **(check)** is not verified yet and must be
confirmed before we rely on it.

---

## Status, 12 Dec: about 3 h now + 5 h at the venue

**Built and checked tonight** (all tests pass, build passes, checked in the browser):
- **Offline storage:** visits are saved in IndexedDB on the device ([src/store/visits.ts](src/store/visits.ts)) and moved over from the old localStorage store.
- **Sync queue:** every save is marked pending and sent to `/api/sync` when online ([src/store/sync.ts](src/store/sync.ts)). The sync badge shows sent ✓, waiting ◷ or failed !.
- **ANM register on the server** ([server/registry.ts](server/registry.ts)): a file on the laptop (`.data/registry.json`), or Supabase if `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` are set. The Supabase adapter is written but **untested** (no project yet).
- **Login:** demo ASHA and ANM IDs with a 4-digit PIN on a number pad, checked offline ([src/data/demoUsers.ts](src/data/demoUsers.ts) lists the demo logins).
- **ANM view** (`/?view=anm`): SOS cards with Acknowledge, and the table of received visits. It reads only from the server.
- **Demo page** (`/?view=demo`): the ASHA app in a 360 × 780 phone frame beside the ANM view. The phone's network icon (or the N key) switches the ASHA app offline.
- **SOS inside the chat** (13 Dec): a danger sign brings an offer card (two levels: emergency now / refer today). Saying "emergency", "SOS" or "madad" also starts it. The card has 108 / 102 call buttons (on the laptop demo they tell you to call from your phone), "what to say on the call" read aloud, ANM told or queued (with SMS text when offline), waiting steps marked for doctor review, and status taps: called → arrived → left → reached (which hospital) → seen → outcome. After 30 min (1 min in the demo frame) it asks "ambulance not here?" with call again / 112 / other vehicle. There is a red banner on the ASHA app while an emergency is open, an Emergencies list on her dashboard, and the ANM card fills in live.
- **Women, ASHAs and visit checks** (13 Dec): assigned lists, the covering / different woman question, the spoken check against her last visit, and on the ANM side flags, a compare box, Keep latest / Keep earlier (set aside, never deleted), notes to the ASHA, her bell and one-tap replies. See the design section below.
- **Every screen in 12 languages:** the new strings go through `npm run translate` like the rest (machine translated; review by native speakers before field use).

**Built on 13 Dec (finals-day branch, plan `plans/2026-12-13-1100-finals-build.md`):**
- **Logbook** tab in the ASHA app ([src/components/Logbook.tsx](src/components/Logbook.tsx), logic in [src/domain/logbook.ts](src/domain/logbook.ts)): my women, High risk / Emergency / Note / Due chips, filters with counts, and a timeline per woman (visits, emergencies, ANM notes) with a "New visit for her" button. Marathi and Hindi strings are hand-written. The phone only knows the register's latest visit for each woman, so older visits by other ASHAs are not in her timeline yet.
- **Form:** "Td" replaces "TT" in labels and spoken prompts for English, Hindi and Marathi (the other languages still say TT until `npm run translate` runs again; the parser accepts both). **RCH ID** is a typed 12-digit field on the record, carried over to her next visit, shown in the Logbook and the ANM list.
- **Clean demo data:** `node scripts/seed-demo.ts` replaces everything for ANM 2001 with Sunita, Pooja (high risk), Kamla (Rekha's) and Anita (no visit). A small **Reset demo** button on the demo page clears this browser's data (language kept). The ANM list now also shows women with no visit yet.
- **Offline:** checked on the laptop-file register: "1 waiting" with the network switch off, then "All sent" and it appears on the ANM side. With an unreachable register, `/api/sync` and `/api/registry` answer 503, the phone keeps the visit pending, and the ANM view keeps its last list with a note.
- The file register now re-reads `.data/registry.json` when another process (the seed script) changes it.

**13 Dec, afternoon** (plan `plans/2026-12-13-1145-anm-verify-sos-demo.md`):
- **ANM verifies visits.** The ANM marks each visit Verified or Sent back (with a note that reaches the ASHA's bell), or presses "Verify all clean visits". It is a check after the fact, never a gate: visits still reach the ANM at once. The ASHA's Dashboard shows "This month: n visits · v verified by ANM" and a "sent back: tap to see" line, and the Saved list and Logbook show the tick or the note. A change to the ASHA's copy of a visit drops its tick by itself (tested; there is no edit screen, so not demoable). No table change: it uses the existing `review` column.
- **SOS on stage, no phone call.** The demo frame never dials; the call buttons show "Demo: no real call is made". Plain step names (Help called, on the way / Help arrived / Left for hospital / Reached hospital / Seen by doctor). The ASHA can report steps by voice or text ("ambulance aa gayi", "PHC pahunch gaye", "bharti ho gayi"; English, Hindi, Marathi), and they land on her card and the ANM's. Saying the emergency is over ("contained", "discharged") asks **"Close the emergency?"** with one tap, then the visit resumes with its pending question. **Voice never closes an emergency without that tap.**
- **ASHA Dashboard** shows only the emergency while one is open; the usual dashboard returns once it is handled. The header and banner no longer get squashed on tall screens.
- **ANM emergency card** shows "Help arrived in n min" (green within 20, amber to 30, red above) or "Waiting n min since the call".
- **Demo-only "108 tracking" card**, clearly labelled DEMO: simulated, only inside the demo frame; its clock runs fast.
- **ANM rates the ASHA after a discharge.** The seed has one closed emergency (Pooja Kumari, admitted, 3 days ago). **ANM: open the closed case → 4 stars → speak one line → Save. ASHA: bell → rating card → dashboard.**
- **Not done / known:** an ASHA cannot edit a saved visit (so "edit → unverified" is covered by tests only); a phone's Logbook shows the register's latest visit per woman plus visits saved on it; nine languages still say TT; the Vercel preview. Registry and server changed: **restart the dev server** after pulling.

**Supabase is live and checked:** `node scripts/registry-live-check.ts` passes all lines, and a visit saved on the ASHA side appeared on the ANM side in about 1 s with the badge "Register: cloud (Supabase)". Table SQL (with the `service_role` grant) is in `scripts/registry.sql`. **Not done:** the Vercel preview link (stretch). The stage demo runs on localhost.

### Emergency phrases that work offline (no AI helper needed)

The rules hear these by themselves, with the form language on English, Hindi or Marathi. "Now" raises the emergency offer at once; "Today" says see the PHC today. All of this is decision support, to be reviewed by a doctor.

| Level | English | Hindi (Latin or Devanagari) | Marathi |
|---|---|---|---|
| **Now** | she is bleeding · she fainted · severe stomach pain · difficulty breathing · water broke · baby not moving · high fever · fits · chest pain · she fell | khoon aa raha hai · behosh ho gayi · tez pet dard · saans phool rahi hai · paani aa raha hai · bachcha hilta nahi · tez bukhar · दौरे · seene mein dard · gir gayi | रक्त जात आहे · बेशुद्ध झाली · पोटात खूप दुखते · धाप लागते · पाणी जात आहे · बाळ हलत नाही · तिला खूप ताप आहे · छातीत दुखते · ती पडली |
| **Today** | fever · stomach ache · vomiting · dizzy · swelling · jaundice | bukhar hai · pet dard · ulti · chakkar aa raha hai · sujan · peeliya | ताप आहे · पोटात दुखते · उलटी झाली · चक्कर येते · कावीळ |
| **A number counts** | fever 103 (→ now) · fever 101 (→ today) | bukhar 103 · bukhar 101 | |
| **Quiet** | no bleeding · fever 37 · sab theek hai | bukhar nahi hai · koi dikkat nahi | ताप नाही |

- **A vague worry asks one question:** say **"tabiyat kharab hai"** (or "unwell", "तबीयत खराब", "बरं नाही"): the app asks "What is happening to her?" and shows chips (Bleeding · Fits · Fever · Fainted · Severe pain · Breathing trouble · Baby not moving · Water leaking). Tap **Fainted** and the emergency offer appears. It is not an SOS by itself.
- **Asking for help directly:** "ambulance bulao", "hospital le jao", "jaldi aao", "serious hai", "एम्बुलेंस बुलाओ", "रुग्णवाहिका", "दवाखान्यात न्या" start the emergency at once.
- **Negation is understood:** "no bleeding" and "bukhar nahi hai" raise nothing, but "baby not moving" and "bachcha hilta nahi" do.
- **Said while an emergency is open**, these are status lines, not new emergencies: "ambulance aa gayi", "रुग्णवाहिका आली".

**At the venue (5 h):**

| Time | Do |
|---|---|
| 0:00–0:15 | Read the rules; `npm install`, `npm run dev`, open `/?view=demo`, log in on both sides |
| 0:15–1:45 | **SOS screen**: signs, call ambulance (demo number), queued ANM alert, status steps, "ANM acknowledged" |
| 1:45–2:45 | **Logbook**: my women, her timeline, high-risk / SOS filters |
| 2:45–3:15 | **Form**: Td instead of TT, RCH ID, ANC number, HRP |
| 3:15–3:30 | Home tiles if time allows, otherwise skip |
| **3:30** | **Feature freeze** |
| 3:30–4:15 | Full demo run 3×: Wi-Fi off/on, the phone call; record the backup video |
| 4:15–5:00 | 5 slides, rehearse with a timer, Q&A answers |

**Cut for now (slide: "next"):** voice cleanup pipeline and test set, lighter build and service worker, personal dictionary, incentive tracker, MCP card photo.

**Note on offline with Wi-Fi off:** the dev server runs on the laptop, so the app keeps loading. The ASHA app sees `navigator.onLine` go false and queues saves. Speech (Gnani) won't work with Wi-Fi off, so **speak the visit first, then turn Wi-Fi off** before Save and SOS. The schedule in section 11 below is from the 24-hour plan and is replaced by this table.

---

## Design: SOS inside the conversation (13 Dec)

### What happens in India today (research)
- **Numbers.** **108** is the emergency ambulance: BLS/ALS, an EMT and a driver. **102** is patient transport
  for pregnant women and newborns: free under **JSSK**, home → facility, facility → higher facility, and drop
  back home after discharge. **112** is the single emergency number, and most states route medical calls
  from it to 108. In May 2026 the Supreme Court told all states to merge 108/102 into 112 within three
  months (reported, not checked against the court order).
- **A call to 108 or 102** reaches an **Emergency Response Centre**:
  1. A call-taker asks what happened and where.
  2. A dispatcher finds the **nearest free ambulance by GPS** and the right hospital.
  3. The dispatcher tells the caller what to do while waiting.
  4. The ambulance takes her to a suitable government facility, and the EMT gives care on the way.

  It is free, and needs only a phone signal, no data.
- **Response time.** The national ambulance guidelines set **20 minutes** as the standard; a review cites
  **up to 30 minutes in rural areas**.
- **The ASHA's role.** She takes a woman with danger signs to the **FRU (First Referral Unit) or hospital
  immediately**, arranges transport and **often goes with her**. Pre-referral medicine (magnesium sulphate
  for eclampsia) is given by the **ANM or a skilled birth attendant, not the ASHA**, so the ANM must hear at once.
- **What the call-taker needs:** what is wrong, where she is (village, landmark), a phone number to call
  back. A worker under stress forgets these. **The app can hand her the words.**

### Two levels of danger (plain rules, as now)
| Level | Signs | The app offers |
|---|---|---|
| **Emergency now** | bleeding, convulsions/fits, very high BP (≥160/110), BP high with severe headache or blurred vision, baby not moving, severe abdominal pain, water leaking or labour pains before time, unconscious | **Start emergency help** |
| **Refer today** | high BP (≥140/90), Hb below 7, fever, swelling | **Plan a PHC visit today**, with the option to escalate to an emergency |

### The flow, all inside the chat (voice or buttons)
1. **Offer.** The danger warning is followed by a red card: *"This is an emergency: bleeding. Start emergency
   help?"* with **Start** and **Not now**. Saying "emergency", "madad" or "SOS" at any time also opens it.
2. **Call.** **📞 108 Emergency ambulance** (life in danger) and **📞 102 Pregnancy transport (free)**. Under
   them, **"What to say on the call"** is shown and read aloud, built from the visit: *"Pregnant woman,
   8th month, heavy bleeding, BP 168/112. Sunita Devi, ward 4, Rampur, near [landmark]. Call back on
   [number]."* Tapping a number opens the phone's dialler, which works with no data.
3. **ANM told at once.** The alert goes to the ANM view when online. Offline, it is queued, and the SMS
   text is ready to send by SMS.
4. **While waiting.** 3–4 steps read aloud: *Go with her. Take her MCP card. Keep her lying on her left side.
   Nothing by mouth.* **Clinical lines are copied from the ASHA module and marked for doctor review.**
5. **Status, one tap each, shown in the chat and on the ANM's SOS card in real time:**
   **Ambulance called → Ambulance arrived → Left for hospital → Reached [PHC / CHC / FRU / district
   hospital] → Seen by doctor → Outcome** (admitted · referred higher · treated and sent home · delivered).
6. **If the ambulance is late.** After **30 minutes** with no "arrived", the chat asks: *"Ambulance not here
   yet?"* and offers **Call again**, **Call 112**, **Call ANM**, or **Going by other vehicle** (still free:
   JSSK covers transport).
7. **Close.** **Emergency handled** asks for the outcome and sets a **follow-up visit within 2 days**. The
   emergency stays in her logbook timeline.

### Where it shows
- **ASHA app:** while an emergency is open, a red banner stays at the top (*"Emergency open: Sunita Devi,
  reached CHC 12 min ago"*), with its status buttons. The dashboard gets an **Emergencies** list.
- **ANM view:** the SOS card fills in step by step, with times. **Acknowledge** and **"PHC MO informed"**
  are sent back to the ASHA's chat.

### Demo (laptop)
High BP + headache + blurred vision → red card → **Start** → **108** (you call the demo number on your
phone) → status taps → the ANM card fills in live → Wi-Fi off/on shows the alert queueing and arriving.

### Build estimate
About 1.5 to 2 hours. SOS records and their sync to the ANM already exist (`src/store/sos.ts`); this adds the
chat cards, the two danger levels, the call script, the status steps with the late-ambulance nudge, the
ASHA banner and dashboard list, and the richer ANM card.

---

## AI and offline (13 Dec)

- **Today:** Gemini reads the transcript into fields the rule parser misses, and handles 10 more languages. The key is in .env; "AI helper is busy" means its free daily limit is used up, so turn on billing for it.
- **Next:** Wispr-style cleanup of misheard words using context (the question asked, her women's names, medical words); an ANM note written in the ASHA's language; a one-line history per woman for the ANM; reading BP, Hb and Td dates from an MCP card photo.
- **Never:** AI never decides danger (the rules are code), never invents a number, and never changes a saved record without the ASHA confirming.
- **Offline:** the rule parser and danger rules run on the phone. Voice uses Chrome on-device speech if the language pack is there; otherwise quick-reply buttons or typing, with the audio kept with the visit.
- **Back online:** each visit saved offline gets an AI pass. Extra fields it finds come to her as suggestions in the bell inbox, and she accepts or rejects them. The visit is never held back from the ANM waiting for AI: a danger visit must reach the ANM at once.

---

## Design: women, ASHAs and visit checks (13 Dec)

### The rule everything follows
**Every woman has exactly one ASHA.** The ANM's register is the master list. Each woman in it is assigned
to one ASHA, the one who covers her village or hamlet. Two ASHAs never record the same woman *by accident*.

### 1. Who is in whose list
- **New woman:** the ASHA who records her first registers her, and she is assigned to that ASHA. The ANM
  sees her as **New** and can confirm her or reassign her to another ASHA.
- Each ASHA's phone keeps **"My women"** (her assigned list) from the last sync, so it works offline.
- Her phone also keeps a **short list of every woman in the sub-centre** (name, ward, husband's name,
  assigned ASHA only), just to catch a name that belongs to someone else.

### 2. When an ASHA names a woman
| She names… | What happens |
|---|---|
| A woman in **her** list | The visit is added to that woman's record and her details carry over. Normal case. |
| A woman in **another ASHA's** list | Warning: *"Sunita Devi, ward 4 is Rekha Yadav's woman."* Two choices: **"I am covering for Rekha"** (saved as a cover visit, labelled) or **"No, a different woman"** (registered as new, told apart by husband's name). |
| **Nobody's** woman | Registered as new and assigned to her. |

So a second ASHA's visit only happens **on purpose** (leave, emergency, festival duty), and it is
labelled **Cover visit**, which is not an error.

### 3. Every visit is checked against her visit before, whoever made either one
Plain rules in [src/domain/compare.ts](src/domain/compare.ts), already written and tested:
- **Conflict** (cannot both be true): the month went backwards, fewer TT doses, or a different height,
  age, husband, last period date, pregnancies, deliveries or caesarean.
- **Check** (possible but unusual): a weight or Hb jump too big for the days between, a month far from what
  the dates predict, or two ASHAs within 14 days.

It runs in **two places**:
1. **On the ASHA's phone, before Save (prevention).** The app says it out loud: *"At her last visit she was
   in month 8. You said month 2. Is that right?"* She corrects it, or says it is right. Most mistakes stop here.
2. **On the ANM side, when the visit arrives.** Only what got through is flagged: something she confirmed,
   a cover visit, or a visit made offline without the older data on the phone.

### 4. What the ANM sees and does
- **Every woman with 2 or more visits has the dropdown** (normal history: ANC 1, 2, 3, 4…). It is not only
  for problems.
- A woman whose latest visit does not fit the one before gets a flag: red **Details don't match**
  (conflict) or amber **Check details**. The dropdown shows a **compare box**: field, before, latest, why.
- Actions on a flagged woman. **Visits are never deleted**: a visit set aside stays in her history, greyed,
  and can be restored.
  - **Keep latest:** the latest visit becomes her current record; the earlier one is set aside.
  - **Keep earlier:** the latest visit is set aside.
  - **Ask the ASHA:** a note to the ASHA who made the latest visit, pre-filled with the differences; the ANM
    can edit it.

### 5. What the ASHA gets
- A **bell with a count** on her top bar. Messages arrive on the next sync (or as soon as there is network).
- Each message shows the woman, the differences, and three one-tap replies:
  **"My entry is right"** · **"I will visit again and check"** · **"It was a different woman"**.
- The reply goes back to the ANM on the next sync.

### 6. A mismatch's life
Open → Asked ASHA → ASHA replied → Resolved (kept latest / kept earlier). The ANM sees the status on the
woman's row, and a resolved flag goes grey.

### Build order and time
| Step | What | Est. |
|---|---|---|
| A ✅ | Assignment: "My women" + sub-centre list sent to the phone on sync; the other-ASHA warning with "covering" / "different woman"; ANM can reassign | 1 h |
| B ✅ | Check before Save on the ASHA's phone (spoken) | 45 min |
| C ✅ | ANM: flags, compare box, Keep latest / Keep earlier, set aside and restore | 1 h |
| D ✅ | Messages: ANM note → ASHA bell and inbox → one-tap reply → status on the ANM side | 1 h |

About 4 hours in total. **The SOS screen is still not built**, so A–D plus SOS does not fit in the 5 hours at the venue on top of rehearsal.

---

## 0. The story

> "An ASHA worker records a home visit by speaking, even with no internet. If the woman is in danger,
> one tap calls the ambulance and alerts the ANM, and the ANM's register fills itself the moment the
> phone finds a signal."

Everything below serves that sentence. Anything that doesn't gets cut. Working alone, the cut list
(section 11) matters as much as the build list.

### Priorities (solo)

| Priority | Feature | Est. |
|---|---|---|
| P0 | Demo stage: phone frame + ANM screen side by side on the laptop | 1 h |
| P0 | ASHA login (demo IDs + offline PIN), ANM login | 1 h |
| P0 | Offline-first storage (IndexedDB) + sync to the ANM register (Supabase) | 3 h |
| P0 | SOS: call, ANM alert, status until she reaches care | 3 h |
| P0 | Logbook: each woman's timeline | 2.5 h |
| P0 | ANM view: registry + SOS board + acknowledge | 2 h |
| P0 | Form aligned to MCP card and RCH register (Td, RCH ID, ANC no., HRP) | 1.5 h |
| P0 | Simple home screen: 4 big tiles | 1 h |
| P1 | Voice: key terms + context-aware cleanup, scored on a 20-clip test set | 1 h (+ prep) |
| P1 | Lighter build: translations loaded on demand, fewer fonts, service worker | 1 h |
| P2 | Due list, incentive tracker, MCP card photo, personal dictionary, second audio reading | only if ahead |

That's about 17 hours of build in a 24-hour event. It only fits if the prep in section 11 is done
before the finale, and Claude Code does most of the typing (FAQ 09 allows any AI tool). **Dictate the
prompts with Wispr Flow.** The sponsor will like seeing it, and it's faster solo.

---

## 1. How the demo works without a phone

### What the judges see on the laptop
One page, `/demo`, full screen:

```
┌──────────────────────────────┬────────────────────────────────────────────┐
│  ┌────────────────────────┐  │  ANM VIEW (Sub-centre Rampur)               │
│  │ 9:41      ▂▄▆ 4G  🔋    │  │  ┌───────────────────────────────────────┐ │
│  │                        │  │  │ 🔴 SOS  Sunita Devi · ward 4 · 8th mo │ │
│  │   ASHA app at          │  │  │ BP 168/112, headache, blurred vision  │ │
│  │   360 × 780            │  │  │ [Acknowledge]   status: ambulance call│ │
│  │   (low-end Android     │  │  └───────────────────────────────────────┘ │
│  │    screen size)        │  │  Registry: women, visits, sync time …       │
│  │                        │  │                                            │
│  └────────────────────────┘  │                                            │
└──────────────────────────────┴────────────────────────────────────────────┘
```

- **Left:** a CSS phone frame with an `iframe` of the real ASHA app at **360 × 780**, the screen size of
  a typical low-cost Android. It has a fake status bar whose signal icon shows online or offline.
- **Right:** the ANM view, which reads **only from the server**, never from the laptop's local storage.
  Both frames share the browser's storage on one laptop, so this rule is what keeps the demo honest.
  The same rule holds in the real product.
- Also open, in a second tab: the **Supabase table editor**, to show rows arriving in the cloud.

### How to show "offline" honestly
- **Primary: turn the laptop's Wi-Fi off, on stage.** Run the app with `npm run build && npm run preview`
  on the laptop, not the dev server. Then:
  - the app still loads from `localhost` and the service worker;
  - Supabase, Gnani and Gemini become unreachable;
  - `navigator.onLine` goes false.

  That's real offline, not a simulation. When Wi-Fi comes back, the queued records sync.
- **Backup: an in-app "signal" switch** on the phone frame's status bar (keyboard shortcut too). It
  forces the app's `isOnline()` to false. Use it only if Wi-Fi toggling misbehaves. Chrome DevTools'
  "Offline" setting is not reliable with service workers, so don't depend on it.

### The emergency call on the phone
The laptop can't place a phone call, so:
- The SOS screen on the laptop shows **"Calling ambulance (demo number)"** and the number.
- **You call that demo number on your phone at that moment**, holding it up so the judges see it ring.
  Say: "On her phone this button dials 102 directly; I'm doing it from my phone because the demo is on
  my laptop."
- **The demo number is a friend or family member** on standby, never the real 102 or 108. Save it on
  the phone as "Ambulance (demo)" so it's one tap.
- Optional, test today: Windows **Phone Link** can place calls through a Bluetooth-paired Android phone,
  and can be set as the handler for `tel:` links. Then clicking "Call" on the laptop dials through your
  phone. Microsoft documents it, but users report `tel:` links being unreliable, and your phone is
  already unreliable. **Use it only if it works three times in a row in rehearsal.**

### Other laptop adjustments
- **Mic:** use **wired earphones with a mic** (or a USB headset). The laptop mic in a loud hall is the
  biggest risk to the voice demo.
- **Location:** a laptop has no GPS and Wi-Fi location fails offline. In demo mode, use the woman's saved
  village location. In the product, phone GPS works without data.
- **SMS:** there's no phone to receive it. The SOS screen shows the SMS that *would* be sent (text +
  map link). The live alert shows on the ANM view once the laptop is back online. In the product, the
  SMS goes over the cellular network with no internet needed. Say so, but don't build anything around it.
- **"Lightweight" can't be shown on a cheap phone.** Show it instead with:
  - a Lighthouse mobile report (score + size) on a slide;
  - one run of the phone frame with Chrome's **CPU 4× slowdown** to show it stays smooth.

---

## 2. Where data lives (today → plan)

### Today
- Saved visits are one JSON array in the browser's `localStorage`, key `bolo.visits.v2`
  ([src/store/visits.ts](src/store/visits.ts)), on that device only.
- "Submit to ANM" only changes a label.
- `localStorage` is capped at about 10 MB, blocks the screen while saving, can be cleared with site data,
  and has no backup.

### Plan

```
 ASHA APP (works offline)                               SERVER (when online)
 ┌──────────────────────────────┐   sync when online    ┌──────────────────────────┐
 │ IndexedDB (via Dexie)        │ ───────────────────►  │ /api/sync  (our server)  │
 │  women, visits, sos_events,  │   POST outbox items   │   upserts by id          │
 │  outbox                      │ ◄───────────────────  │ Supabase Postgres        │
 │ Service worker caches app    │   acks + ANM replies  │  = the ANM registry      │
 └──────────────────────────────┘                       └──────────────────────────┘
                                                          ▲ ANM view polls /api/registry
```

**On the device: IndexedDB through Dexie.**
- It's asynchronous, holds far more than `localStorage`, and has indexes and live queries for the
  logbook.
- Move the existing `localStorage` visits into it on first load.
- Call `navigator.storage.persist()` after login, so the data isn't evicted when space runs low.

**On the server: Supabase (hosted Postgres).**
- Our existing `/api` routes call its REST API with plain `fetch`: no SDK in the app, **no keys in the
  browser**. This is the same pattern as Gnani and Gemini.
- Tables: `women`, `visits`, `sos_events`, all with client-made UUIDs, `asha_id`, `updated_at`.
- **Fallback if the venue network is dead:** a `REGISTRY=local` setting makes the server write to a JSON
  file on the laptop instead. It's about 30 minutes to build, and it means the demo can't fail on Wi-Fi.
- **Gotcha:** free Supabase projects pause when idle **(check the current rule)**. Open it on 12 Dec and
  on the morning of 13 Dec.

**Sync (outbox pattern):**
1. Every save goes to IndexedDB first, plus an `outbox` entry; the record is `syncState: pending`.
2. Sync runs on the `online` event, on app open, every 15 s while online, and on a tap of the sync icon.
3. `POST /api/sync` upserts by `id`, so sending twice is harmless. The server returns stored ids, and the
   app marks those `synced`. If Supabase is unreachable, the server answers 503 and items stay pending.
4. Each ASHA owns her records, so conflicts are rare: last write wins by `updatedAt`.
5. Sync state on screen: ✓ green "sent", clock amber "waiting for network", ! red "tap to retry".

**Voice when offline:**
- Rule parser and danger rules already run offline (plain TypeScript): **danger detection never needs
  the internet.**
- Chrome 139+ can recognise speech on the device (`processLocally: true`, after a language pack download).
  **Test today on the laptop's Chrome** with `SpeechRecognition.available({langs:['hi-IN','en-IN'],
  processLocally:true})`. If it's available, offline voice works in the demo.
- If not: offline, the worker fills required fields with big tap buttons, and the visit is saved and
  queued. On stage, speak the visit **before** turning Wi-Fi off, then show SOS and saving offline.

---

## 3. Login and identity (demo accounts)

- **Real version (for the pitch):** the block registers the ASHA with an ID, village, sub-centre and
  ANM. The first login uses mobile + OTP; after that she uses a **4-digit PIN that works offline**.
- **What we build:**
  - a seed file with 2 fake ASHAs and 1 fake ANM (fake names and IDs only);
  - a login screen with a big number pad, no keyboard;
  - the PIN checked against a hash on the device, so it works offline;
  - auto-lock after 10 minutes idle;
  - every record tagged with `ashaId`; the ANM sees only her ASHAs.
- On `/demo`, the phone frame starts at the ASHA login and the right side is already logged in as the ANM.
- **No real auth service.** If asked: "Production: OTP through the state's system; out of scope today."

---

## 4. SOS: from flagging danger to getting care

### What's real in India
- ASHAs are taught that a pregnant woman with danger signs must be **taken to the FRU or hospital
  immediately**. Immediate-referral signs include:
  - bleeding from the vagina,
  - loss of foetal movement,
  - headache, dizziness or blurred vision,
  - fever,
  - convulsions or fits,
  - severe abdominal pain,
  - swelling with headache or double vision.
- The ASHA arranges transport and often **escorts** her.
- **102** is free maternal transport under JSSK. **108** is the general emergency ambulance.
- Pre-referral magnesium sulphate (eclampsia) is given by the **ANM or a skilled birth attendant, not the
  ASHA**. That's why the ANM must hear at once.

### What we build
Ways in:
- a red danger rule fires (SOS offered automatically);
- the **always-visible SOS tile**;
- or she says "emergency", "madad" or "SOS".

The SOS screen is one screen, icons, read aloud:

1. **What is wrong**: the detected signs, or 6 picture buttons.
2. **Call ambulance**: `tel:102` (big) and `tel:108`. In **demo mode** these show the demo number
   (section 1).
3. **Alert ANM**:
   - online: the alert goes to the ANM view immediately;
   - offline: it's queued (amber "will send when network returns") and the SMS text that would be sent
     is shown.
4. **While waiting**: 3–4 short steps per sign, read aloud. **The text is copied from the ASHA training
   module and marked "to be reviewed by a doctor".** Not written by us or an LLM. Always: "Go with her.
   Take her MCP card. Don't wait."
5. **Status**: Ambulance called → Left home → Reached hospital → Seen by doctor. One tap each,
   timestamped, synced. If the ANM hasn't acknowledged in N minutes, show "Call ANM".
6. **Referral slip**: one screen to show at the hospital (name, signs, BP/Hb, Td, month, times).

The ANM view shows a red card with **Acknowledge**, the woman's record and live status. The ASHA's
screen then shows "ANM acknowledged".

---

## 5. The form: close to what's really filled

What we found:
- **There's no single national ASHA form.** ASHAs keep a diary (mainly for incentive claims) and a
  village health register, in state formats. One UP study counted 14 separate registers.
- The official ANC record is the **ANM's RCH register**, entered in the **ANMOL** tablet app and synced
  to the RCH portal, which issues the **RCH ID**. The woman carries the **MCP card**.
- **Framing:** Bolo is the ASHA's home-visit record, built to feed the ANM's RCH register.

Changes (1.5 h):

| Change | Why |
|---|---|
| **TT → Td** (Td-1, Td-2, booster), labelled "Td (TT)" | Td replaced TT for pregnant women; the 2018 MCP card still prints TT |
| **RCH ID** (optional, 12 digits) | How the ANM matches our record to hers |
| **Registration date** + "registered in first 12 weeks?" | National target, linked to incentives |
| **ANC number** (1st–4th+) and **PMSMA visit done** (9th of each month) | At least 4 ANCs; PMSMA is the fixed monthly check-up |
| **High-risk pregnancy (HRP) flag** + extended PMSMA follow-ups (3) | ASHA gets ₹100 per HRP follow-up she mobilises |
| **Source of value**: "measured today" / "from MCP card" | BP and Hb are usually measured by the ANM; the ASHA copies them |
| **IFA tablets given (count)**, **albendazole given** **(check on MCP card)** | Recorded with IFA and calcium |

Don't collect Aadhaar or bank details.

Before the finale: look at a printed MCP card. If you possibly can, **phone one ASHA or ANM for 10
minutes** ("What do you write after a home visit? What happens in an emergency?"). One real quote on
the problem slide is worth more than any feature.

---

## 6. Logbook (2.5 h)

- **My women:** each row shows name, ward, month, EDD, risk dot, sync icon, next due date.
  - Search by voice ("Sunita ka record") or by name.
  - Filter chips: **High risk**, **Due this week**, **SOS**.
- **Her timeline:** every visit (BP, Hb, Td, IFA, signs), every SOS with its status steps, and
  referrals, with small BP and Hb trend lines. Synced entries are read-only; "Correct this" adds a
  correction instead of overwriting.
- **My work** (what the ASHA diary is really for): visits this month, ANCs done, HRP escorts, and an
  incentive estimate using only the verified ₹100 per HRP follow-up.
- **Demo data:** before the demo, record 2–3 earlier visits for Sunita **through the app itself**, so her
  timeline already shows a rising BP when today's visit comes in. Keep "no invented data": they're real
  entries made by you.

---

## 7. Simple enough for low literacy (1 h)

What research says:
- Text-heavy menus and deep navigation lose low-literacy users.
- **Colour-coded graphics plus recorded voice** worked for low-literate health workers in Chhattisgarh.
- **Audio for every question** helped in M-SAKHI (Maharashtra).

Rules:
1. **Home = 4 big tiles**, each a picture + word + colour:
   - **New visit** (green, mic),
   - **My women** (blue, book),
   - **SOS** (red, always visible),
   - **Sync** (grey, cloud with status).

   No hamburger menu.
2. **One task per screen**; buttons at least 56 px tall; text 18 px+.
3. **Every screen can speak:** a speaker button reads it; long-press a tile to hear its name.
4. **Colour never alone:** ! for red, ✓ for green, clock for amber.
5. **No typing needed:** voice, number pad, yes/no, picture buttons.
6. **Her language from login.**
7. **Hallway test before the finale:** give the laptop phone frame to 2–3 people who aren't tech users
   and watch where they get stuck. Put "tested with N first-time users" on a slide.

---

## 8. Lightweight (1 h)

Measured now (`npm run build`):
- The JS bundle is **571 KB (153 KB gzipped)**; Vite warns it's over 500 KB.
- The 10 machine translations (~230 KB of JSON) are all in the main bundle.
- The Devanagari font ships in 3 weights (~78 KB each).

Fixes:
1. Load only the chosen language's translation (`import()`).
2. Drop the bundled Devanagari font (Android ships Noto Sans Devanagari) or keep one weight; keep Latin to
   2 weights.
3. Service worker + manifest (`vite-plugin-pwa`): app shell cached, works offline, installable.
4. Budget: under 200 KB gzipped on first load. Prove it with a Lighthouse mobile report screenshot.

---

## 9. Voice accuracy: Wispr Flow's method, our version

**How Wispr Flow gets its accuracy:**
- It's a cloud pipeline: **speech recognition → an LLM that cleans up the text** (removes fillers,
  applies "no, I meant…", formats).
- Fine-tuned Llama models run on Baseten, with an end-to-end target under 700 ms (vendor figure);
  reviews measured 1–2 s.
- It uses context: the app you're in, plus a **personal dictionary**.
- **The accuracy comes from context-aware correction after recognition**, not a magic recogniser.

**Our version, solo-sized:**
1. **Audio:** a wired headset mic and hold-to-talk. This is the biggest single win.
2. **Recogniser hints (Gnani):** medical terms (Td, IFA, Hb, BP, albendazole, PMSMA, JSY, caesarean,
   number words) + **her women's names** from the logbook.
3. **Context-aware cleanup (the Wispr step):** Gemini gets:
   - the raw transcript and alternatives,
   - **the field just asked about**,
   - the vocabulary,
   - and her women's names.

   It returns a corrected transcript under rules: don't invent numbers, only change a name to a known
   name, mark uncertain words.
4. **Confirm numbers:** when the cleanup changed a BP or Hb, or confidence is low, ask "I heard 130 by
   90, correct?" The engine already does this.
5. **Measure:** before the finale, record **20 clips on the laptop with the headset** (Hindi, English,
   Hinglish, fast speech, a TV playing in the background). Write down what each clip says. Score
   **field accuracy** (BP, Hb, Td, IFA, month, name) for Gnani alone vs. Gnani + hints + cleanup. Put
   the before/after on a slide.
6. **Later, not at the finale:**
   - a personal dictionary that learns from her corrections;
   - a second reading from the audio itself;
   - trying ElevenLabs Scribe (Hindi + key term prompting) or Sarvam Saaras on the same test set.

   Published Hindi word error rates are vendor-run and vary (one 2026 benchmark: ElevenLabs ~16%,
   Deepgram ~21%, Sarvam ~22%), so only our test set decides.

**Get a billed Gemini key.** The free tier ran out quickly before.

---

## 10. The 3-minute demo (laptop + phone for the call)

**Setup:**
- Laptop full screen on `/demo`.
- Wired headset mic on.
- Supabase table open in a second tab.
- Phone in hand with "Ambulance (demo)" ready, and a friend on standby to answer.
- Wi-Fi on.

| Time | What happens | What it proves |
|---|---|---|
| 0:00–0:15 | "ASHA workers write every visit by hand, twice. Danger signs get missed. Bolo fixes both." | Problem |
| 0:15–0:30 | Phone frame: ASHA logs in with ID + PIN on the number pad. Home: 4 tiles | Identity, simplicity |
| 0:30–1:05 | Hold mic: "Sunita Devi, ward 4, eighth month, BP 168 by 112, tez sir dard aur dhundhla dikh raha hai, Td dono lag gaye". The form fills, and a **red danger banner** appears | Voice + danger rules |
| 1:05–1:15 | **Turn Wi-Fi off** in front of the judges. The status bar shows offline. Press Save: "saved on phone, waiting for network" | Offline is real |
| 1:15–1:45 | Tap **SOS**: "Calling ambulance (demo)". **Call from your phone**; it rings. Tap "Ambulance called". The ANM alert is queued (amber) | Emergency action without internet |
| 1:45–2:05 | **Wi-Fi on.** Sync turns green, the row appears in Supabase, and the **ANM view on the right shows the red SOS card**. Click Acknowledge; the phone frame shows "ANM acknowledged" | Offline → registry sync, loop closed |
| 2:05–2:25 | Logbook: Sunita's timeline, BP rising across visits, today's SOS steps | Logbook |
| 2:25–2:45 | One slide: voice accuracy before/after (20 clips), app size + Lighthouse, "tested with N first-time users" | Rigour |
| 2:45–3:00 | Who pays (state NHM), the pilot (one block), what's next. "Built solo, hands-free with Wispr Flow." | Business + sponsor |

**If something fails:**
- **Voice fails:** type the same sentence (the type box is one click away).
- **Venue network is dead:** switch the server to `REGISTRY=local` and use the in-app signal switch.
- **The call doesn't connect:** show the SOS screen and say what it does.
- **Everything fails:** play the backup video recorded in hour 20.

---

## 11. Solo schedule

### Before the finale (11–12 Dec)
1. **Read the finale rules on the dashboard.** If continuing the project and pre-building are allowed,
   start the P0 build now and use the finale for polish. The schedule below assumes the worst case
   (build at the finale).
2. Create the Supabase project and the 3 tables; put the keys in `.env`.
3. Get a billed Gemini key; check that the Gnani key still works.
4. **Test on the laptop's Chrome:** on-device speech for `hi-IN` and `en-IN`; Phone Link calling (optional).
5. Record the 20-clip voice test set with the headset, and write down what each clip says.
6. Look at an MCP card; try to call an ASHA or ANM.
7. Draft the 5 slides (problem, demo, how it works + safety, results, who pays + next).
8. Buy or borrow a wired headset mic; arrange the friend for the demo call; charge everything.

### At the finale (24 h, one person)

| Hours | Build |
|---|---|
| 0–0.5 | Rules, scope lock, write today's list on paper |
| 0.5–1.5 | `/demo` stage page (phone frame + ANM side), demo mode switch |
| 1.5–2.5 | Login + PIN, seed accounts, home tiles |
| 2.5–5.5 | Dexie stores + migration, outbox, `/api/sync`, Supabase upsert, sync icon, `REGISTRY=local` fallback |
| 5.5–8.5 | SOS flow: signs, call screen, queued ANM alert, status steps, referral slip |
| 8.5–10.5 | ANM view: registry, SOS board, acknowledge → back to the ASHA |
| 10.5–12 | Form changes (Td, RCH ID, ANC no., HRP, source), tests pass |
| 12–15 | **Sleep (3 h). Don't skip it.** Solo pitching on no sleep loses more points than any feature earns |
| 15–17.5 | Logbook: list, filters, timeline, my work. Record Sunita's earlier visits |
| 17.5–18.5 | Voice: hints + cleanup prompt; run the 20-clip score |
| 18.5–19 | Lighter build: lazy translations, fonts, service worker; Lighthouse screenshot |
| **19** | **Feature freeze.** Only bug fixes from here |
| 19–20.5 | Full demo run-throughs on `/demo` with Wi-Fi toggling; fix what breaks |
| 20.5–21.5 | Record the backup video; finish slides |
| 21.5–24 | Rehearse 3× with a timer, out loud; prepare Q&A answers |

**Cut order if behind:**
1. P2 items
2. Lighter build (show the plan on a slide instead)
3. Voice cleanup (keep only hints)
4. "My work" tab
5. Referral slip
6. ANM acknowledge (keep the ANM alert card)

**Never cut:** login, offline save + sync, SOS, logbook, ANM alert.

---

## 12. Q&A to expect

- **"What did you build here vs before?"** Round 2 had the voice form. The finale added login, offline
  sync, SOS, the logbook and the ANM view.
- **"Why is the demo on a laptop?"** "My phone is broken. The left frame is the app at a low-end Android
  screen size, and here's the Lighthouse mobile report." Be honest; judges respect it.
- **"Is offline real?"** "I turned Wi-Fi off; the app was served from the laptop, and the cloud
  services were unreachable."
- **"What breaks first?"** Hindi recognition in heavy dialect (our fix: hints, cleanup, a personal
  dictionary next). And the free Supabase tier (production: a state-hosted database).
- **"Is an LLM making medical decisions?"** No. The danger rules are plain code you can read. The LLM only
  helps understand speech, and the worker confirms every value.
- **"Who pays?"** The state NHM. Some states now give ASHAs phones (e.g. West Bengal's 2025-26 budget).
  Our running cost is the speech calls per visit: **compute it from the test set.**
- **"Why not ANMOL?"** ANMOL is the ANM's tablet app. Bolo is the ASHA's voice front end that feeds the
  same RCH fields.
- **"Privacy?"** PIN lock, no Aadhaar or bank data, consent asked by voice, data only to her ANM, keys
  never on the device (India's DPDP Act 2023).

---

## Sources

- Hackathon: [official page](https://hackos.scaler.com/wispr/), [Startup77: 24 h Bengaluru finale](https://startup77.com/industry/artificial-intelligence-industry/india-runs-on-voice-hackathon)
- Wispr Flow: [Baseten case study](https://www.baseten.co/resources/customers/wispr-flow/), [VoiceDash review](https://voicedash.ai/wispr-flow-vs-typeless/), [Wikipedia](https://en.wikipedia.org/wiki/Wispr_Flow)
- Speech: [Chrome on-device recognition](https://modernwebweekly.substack.com/p/on-device-speech-recognition-in-pwas), [MDN SpeechRecognition.available()](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/available_static), [60dB Hindi ASR benchmark](https://60db.ai/benchmarks/hindi-asr), [Indic WER summary](https://aisewak.com/indic-speech-recognition-accuracy-benchmark), [ElevenLabs keyterm prompting](https://elevenlabs.io/docs/eleven-api/guides/how-to/speech-to-text/batch/keyterm-prompting)
- Laptop demo: [Phone Link calls](https://support.microsoft.com/windows/apps/make-and-receive-phone-calls-from-your-pc), [Phone Link and tel: links](https://learn.microsoft.com/en-us/answers/questions/4007141/phone-link-tel-links), [DevTools offline and navigator.onLine](https://raymondcamden.com/2016/09/15/chrome-network-emulation-and-change-events), [Workbox offline testing](https://developer.chrome.com/docs/workbox/improving-development-experience)
- Forms: [MCP card 2018](https://nhm.gov.in/New_Updates_2018/NHM_Components/Immunization/Guildelines_for_immunization/MCP_Card_English_version.pdf), [MCP guide book (Td)](https://nhm.gov.in/New_Updates_2018/NHM_Components/Immunization/Guildelines_for_immunization/MCP_Guide_Book.pdf), [ANC card / Td note](https://medstream.in/blog/anc-card-format/), [ANMOL manual](https://nhmmizoram.org/upload/Anmol%205.0.12%20User%20Manual_28May2024.pdf), [ASHA facilitator handbook](https://nhm.gov.in/images/pdf/communitisation/asha/Handbook_for_ASHA_Facilitators.pdf), [IHAT UP study](https://www.ihat.in/wp-content/uploads/2022/04/Strengthening-ANC-through-Community-Interventions-in-Uttar-Pradesh.pdf)
- Emergency: [ASHA Module 6](https://nrhmmanipur.org/wp-content/uploads/2011/01/ASHA-Module-6.pdf), [ASHA reading book 2](https://nhm.gov.in/images/pdf/communitisation/asha/book-no-2.pdf), [ASHA certification aide](https://nhsrcindia.org/sites/default/files/2025-05/Supplementary%20Book_ASHA%20Certification.pdf), [102 vs 108](https://zhl.org.in/blog/what-is-the-difference-between-102-108-ambulance-services/), [JSSK](https://nhm.gov.in/New_Updates_2018/NHM_Components/RMNCHA/MH/Guidelines/JSSK_Final_English.pdf), [MgSO4 pre-referral](https://pmc.ncbi.nlm.nih.gov/articles/PMC6020005), [PMSMA](https://pmsma.mohfw.gov.in/about-scheme/)
- Offline and storage: [web.dev persistent storage](https://web.dev/articles/persistent-storage), [web.dev offline data](https://web.dev/learn/pwa/offline-data), [MDN storage quotas](https://developer.mozilla.org/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria), [offline-first PWA patterns](https://alamb-hex.github.io/blog/2026/01/21/building-true-offline-first-pwas), [Dexie](https://dexie.org/), [CHT offline-first](https://docs.communityhealthtoolkit.org/core/overview/offline-first)
- Low literacy and ASHA phones: [low-literate CHW design](https://www.sciencedirect.com/science/article/abs/pii/S107158191830048X), [M-SAKHI evaluation](https://chwcentral.org/wp-content/uploads/Evaluation-of-Impact-of-the-M-SAKHI-mHealth-App-on-Knowledge-Skills-and-Acceptance-of-use-of-App-by-Maternal-and-Child-Health-Community-Health-Workers-in-Rural-Maharashtra.pdf), [Antara Foundation CHW report](https://antarafoundation.org/wp-content/uploads/2025/12/Digital-Tools-and-Human-Touch-Ecosystem-Insights-on-Community-Health-Worker-Enablement-in-India-3.pdf), [West Bengal phones for ASHAs](https://www.thestatesman.com/bengal/state-allocates-rs-200-cr-for-smartphones-to-asha-anganwadi-workers-1503397832.html)
