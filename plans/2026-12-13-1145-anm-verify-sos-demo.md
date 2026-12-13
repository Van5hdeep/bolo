# Plan: ANM verifies visits, SOS status on screen and by voice

Status: in progress
Approved by the user: 13 Dec 2026, 11:45, at the finale (revised 11:55: no demo phone call; the user is solo)
Branch: `finals-day` (the user merges it to `main` themselves)
Time box: about 1 h 15 min of build. **Cut order if short:** step 5 first, then step 4. Steps 2 and 3 matter most.

## Ground rules (same as the 11:00 plan)

- **Run this only after `plans/2026-12-13-1100-finals-build.md` is `done`.** If it's still `in progress`, finish that one first; it's the one blocking the demo.
- Sonnet builds; the Opus advisor is on. Call it before step 3 and before you report done.
- Work in `C:\Vanshdeep\pers\bolo\bolo` on `finals-day`. Never switch branches, merge, or push to `main`. Commit after each step that passes its check; push `finals-day` at the end.
- Keys are typed by the user, never pasted into chat, never committed.
- **No Gemini.** New strings get `en` and `hi` in `src/data/extraSource.ts` and `mr` in `src/data/translations/mr.json`, written by hand.
- Tick steps off here; set `Status:` to `in progress` now and `done` at the end. If a check fails and can't be fixed in 15 minutes, note it under the step, skip it, go on.
- Don't change the Supabase table. Everything below fits the existing `records` columns.

## Why (what the user approved)

- **ANM verification is a check after the fact, not a gate.** In the field the ANM checks ASHA work against her registers around the 26th–30th of each month before the incentive claim goes to the block. So visits keep reaching the ANM the moment they sync (danger signs are never held back); the ANM then marks each one **Verified** or **Sent back** with a note. The ASHA sees her verified count, which is what her claim depends on.
- **The app can't see the ambulance:** 108 has no public API. It tracks what the ASHA reports, with times, and makes reporting easy (voice). A clearly labelled demo card shows where a 108 tracking SMS would plug in (Tamil Nadu is piloting one with the driver's number, a live link and an arrival time).
- **No phone call in the demo.** The user is solo, so nobody would answer. The emergency is shown entirely on screen: the ASHA's card and the ANM's card moving through the steps, with times. A real call integration is for a production build, not this demo. Never dial 102, 108 or 112.

---

## Steps

### 0. Preflight (5 min)
- [x] `git branch --show-current` is `finals-day`; the 11:00 plan's status is `done`.
- [x] `npm test` and `npm run build` pass (347 tests).

### 1. ANM page: honest message when nothing has loaded (5 min) — DONE (checked in the browser with a failing fetch: first message before any load, then "…last copy. (last update 11:56)" after a good load)
`src/components/AnmView.tsx` shows "Cannot reach the register. Showing the last copy." even when nothing was ever loaded (an empty page under that line looks broken).
- Track whether any load has succeeded. Before the first success: "Cannot reach the register yet. Visits will show here once it's back." After a success: keep the current "showing the last copy" line, plus the time of the last good load ("last update 11:52").
- New strings in `en` / `hi` / `mr`.

**Check:** with the server stopped or the key wrong, the ANM page shows the first message; after one good load then a failure, the second one with a time. Commit: `ANM view: say when the register has never loaded`.

### 2. SOS on stage: status on screen, by voice, plain step names (25 min) — DONE (checked in the demo frame: raise SOS, tap 108 → demo note + "Help called, on the way (108)"; "ambulance aa gayi" → Help arrived; "PHC pahunch gaye" → Reached hospital (PHC); "bharti ho gayi" → "Emergency handled: Admitted"; ANM card followed each step within ~3 s; zero /api/extract calls)

**a. Call buttons in the demo frame: no call, just the status**
- Today, in the demo frame, tapping 108 / 102 / 112 shows `sos.demoCall`: "call {number} from your phone now (demo number…)". There is no phone and no one to call, so change that text (`en`, `hi`, `mr`) to: "Demo: no real call is made. The status below is what the ASHA reports." Keep the rest of `call()` in `src/components/SosCard.tsx` as is: it still marks "Help called" with the number and the time.
- Outside the demo frame the buttons stay plain `tel:` links (unchanged). No QR code, no demo phone number, no new dependency.

**b. Plain step names** (labels only; keep the step keys `called / arrived / left / reached / seen` and the data unchanged). In `src/data/extraSource.ts` (`en`, `hi`) and `mr.json`:
- called → "Help called, on the way"
- arrived → "Help arrived"
- left → "Left for hospital"
- reached → "Reached hospital"
- seen → "Seen by doctor"
- outcome set → "Emergency handled: {outcome}" wherever the outcome is shown as the closing line.

**c. Status by voice**
- New pure function in `src/domain/sosVoice.ts`: `sosStepFromSpeech(text): { step?: SosStep; outcome?: string } | null`. It recognises short status phrases in English, Hindi (Devanagari and Latin) and Marathi, for example:
  - arrived: "ambulance aa gayi", "gaadi aa gayi", "ambulance arrived", "एम्बुलेंस आ गई", "रुग्णवाहिका आली"
  - left: "nikal gaye", "left for hospital", "निकल गए", "निघालो"
  - reached: "pahunch gaye", "PHC pahunch gaye", "reached hospital", "पहुँच गए", "पोहोचलो" (a facility word like PHC / CHC / district sets the facility too, using the existing `FACILITIES`)
  - seen: "doctor ne dekha", "seen by doctor", "डॉक्टर ने देखा", "डॉक्टरांनी पाहिले"
  - outcome: "bharti ho gayi" / "admitted" / "भर्ती" → admitted; reuse the existing `OUTCOMES` keys.
  Return `null` for anything else.
- In `src/App.tsx`, where heard text is handled (near the `SOS_WORDS` check, about line 300): if an emergency is open for the current woman (or exactly one is open) and `sosStepFromSpeech` matches, call `updateSos` / `markSosStep` with that step (or outcome), add the usual status line to the chat, and **don't** send the text to the visit engine. Otherwise behave as now.
- Tests: `tests/sosVoice.test.ts` covering each step in en / hi / mr, a facility, an outcome, and two non-matches (e.g. "BP 140 by 90", "aaj aayi thi").

**Check:** `npm test` and `npm run build` pass. In the browser at `/?view=demo`: raise an SOS (say or type "emergency, she is bleeding"), tap 108 → the new demo note shows and "Help called, on the way (108)" is marked with the time; type "ambulance aa gayi" → the card marks Help arrived with the time, the chat shows the line, the ANM card updates within about 10 s; type "PHC pahunch gaye" → Reached hospital, facility PHC. Commit: `SOS: voice status updates, plain step names, demo note without a call`.

### 3. ANM verifies visits; the ASHA sees her verified count (45 min) — DONE (see session notes for the two changes from this design)

Call the advisor before starting.

**Data (no table change):** the ANM-owned `review` jsonb on a visit record gains optional fields. `Review` in `server/registry.ts` becomes:
```ts
interface Review {
  setAsideAt?: string; setAsideBy?: string
  verifiedAt?: string; verifiedBy?: string; verifiedFor?: string  // the visit's updatedAt when verified
  sentBackAt?: string; sentBackBy?: string; sentBackNote?: string; sentBackFor?: string
}
```
- **A visit counts as verified only while `review.verifiedFor === record.updatedAt`.** If the ASHA edits the visit, its `updatedAt` moves and the tick drops by itself; no clearing code needed. Same rule for sent back.
- **Fix every place that treats any `review` as "set aside"** to look at `review?.setAsideAt` instead: `src/components/AnmWomen.tsx` (lines about 69, 70, 270), `server/registryRoutes.ts` (about 115). Restore (`registryRoutes.ts` about 289) must clear only the set-aside fields, not a verification. Search for other `.review` uses first (`grep -rn "review" src server`).
- Put the pure rules in `src/domain/verify.ts`: `isVerified(record)`, `isSentBack(record)`, `isClean(findings, record)` (no conflict or check findings, not set aside, not already verified), with tests in `tests/verify.test.ts`.

**Server (`server/registryRoutes.ts`, `/api/anm`):**
- `action: 'verify', visitIds: string[]` → for each visit of this ANM, merge `{ verifiedAt: now, verifiedBy: anmId, verifiedFor: record.updatedAt }` into `review` (keep set-aside fields), and clear the sent-back fields.
- `action: 'sendBack', visitId, note` → merge `{ sentBackAt, sentBackBy, sentBackNote: note, sentBackFor: record.updatedAt }`, clear verified fields, and also post the note as a message to the ASHA (reuse the existing `message` action's code) so it reaches her bell.
- `/api/sync` reply gains `reviews: { id, verified: boolean, sentBack: { at, note } | null }[]` for the ASHA's own visits (like `acks`, read through the registry so both backends work).
- Tests in `tests/registry.test.ts` (file backend): verify → re-upsert the same visit unchanged → still verified; re-upsert with a newer `updatedAt` → not verified; set aside then restore → verification kept.

**ANM side (`src/components/AnmWomen.tsx`):**
- Each active visit row: a **Verify** button and a **Send back** button (Send back opens the existing note box with the visit prefilled). A verified visit shows "✓ Verified 11:52" instead of the buttons; a sent-back one shows "Sent back" and the note.
- At the top of the Women section: **Verify all clean visits (N)**, verifying every visit `isClean` says yes to. Visits with a mismatch must be resolved first (keep / ask), as now.
- Danger and emergencies are untouched: they still show first, at once.

**ASHA side:**
- `src/store/sync.ts` → pass `reply.reviews` to the visits store; `src/store/visits.ts` keeps `anm?: { verified: boolean; sentBack?: { at: string; note: string } }` on each saved visit **without** changing its `updatedAt` or `syncState`.
- Dashboard (`src/components/Dashboard.tsx` and `computeStats` in `src/domain/stats.ts`): "This month: {n} visits · {v} verified by ANM", and a line for any sent back ("2 sent back: tap to see"), which opens the Saved list or the inbox.
- Saved visits (`SavedVisits.tsx`) and the Logbook timeline (`Logbook.tsx`): "✓ Verified by ANM" or "Sent back: {note}" on each visit.
- Strings `en` / `hi` / `mr`.

**Check:** `npm test` and `npm run build` pass. In the browser at `/?view=demo` after `node scripts/seed-demo.ts` + Reset demo: the ANM presses Verify all clean visits → the seeded visits show ✓; within about 10 s the ASHA dashboard shows "· N verified by ANM" and the Logbook shows the ticks. The ANM sends one back with a note → the ASHA's bell shows it and the visit shows "Sent back". The ASHA edits and saves that visit again → the ANM sees it unverified. Commit: `ANM verifies visits; ASHA sees verified and sent-back visits`.

### 4. Arrival time on the ANM's emergency card (10 min) — DONE (checked: "Waiting 0 min since the call", then "Help arrived in 0 min (national target …)" in green; thresholds tested)
- In the ANM SOS card (`src/components/AnmView.tsx`): when `steps.called` and `steps.arrived` both exist, show "Help arrived in {n} min (national target 20 min, 30 in rural areas)", green within 20, amber 21–30, red above 30. While waiting: "Waiting {n} min since the call".
- Pure helper `minutesBetween` with a test.

**Check:** with the step 2 flow, the ANM card shows the minutes. Commit: `ANM: time from call to help arriving`.

### 5. Demo-only 108 tracking card (optional, 20 min; first to cut) — DONE (shown only inside the demo frame, labelled "DEMO: simulated"; checked: 12 → 7 min → "Should be arriving now", then the late question appears. The demo clock runs fast, 1 real minute = 12 minutes, so the countdown ends when the existing 1-minute demo late-nudge fires; the card says so.)
- In `SosCard.tsx`, only when `inDemoFrame()` and the `called` step is set: a card with a visible **"DEMO: simulated"** label showing what a 108 tracking SMS would bring: "Ambulance assigned · Driver: (demo) · Arriving in about 12 min", with a countdown. When the countdown passes without Help arrived, the existing late nudge shows. One line under it: "When 108 shares tracking, this fills in by itself."
- Never shown outside the demo frame; never presented as real data.

**Check:** visible in the demo frame only, labelled, countdown works. Commit: `Demo: simulated 108 tracking card`.

### 6. Finish (10 min)
- [x] `npm test` and `npm run build` pass (347 tests).
- [ ] Add a short "13 Dec, afternoon" bullet list to the Status section of `finals-plan.md`.
- [ ] Set `Status: done`, commit, `git push origin finals-day`.
- [ ] Call the advisor, then tell the user in a few lines what works, what was skipped, and the stage steps below.

## Stage steps for the SOS (for the user)
1. Say "emergency, she is bleeding" → Start → tap 108. The card marks "Help called, on the way" and shows the "what to say on the call" script; read it aloud to show what the ASHA would tell 108. No call is made.
2. Say "ambulance aa gayi", then "PHC pahunch gaye", then "bharti ho gayi". Each step lands on the ASHA card and the ANM card with times, and the ANM card shows the arrival minutes.
3. On the "next" slide: a real 108 / telephony connection is for the production build.

---

## Session notes (13 Dec, afternoon)

- **Added at the user's request (after step 2):** an emergency that was handled by saying so ("bleeding has been contained and she is discharged") stayed open, because the text went to the visit form. Now: "discharged / sent home / contained / stable / emergency over" (en, hi, mr) are recognised while an emergency is open; the app asks **"Close the emergency for {name}? Outcome: …"** (or asks for the outcome when none was said) with Yes / No; Yes closes it, tells the ANM, and **the visit resumes with the question it was waiting on** ("Back to the visit. What was the BP?"). The same resume happens when the emergency is closed from its card buttons. This replaces step 2's "outcome by voice closes at once": **voice never closes an emergency without a tap.** Tests in `tests/sosVoice.test.ts`.
- **Dashboard:** while an emergency is open the ASHA Dashboard tab shows **only** that emergency; the usual dashboard returns when it is closed. The old always-on "Emergencies" list (with "No emergencies") is gone from the dashboard; past emergencies are in the Logbook timeline.
- **Layout bug:** on screens taller than the phone (the emergency card, inbox) the header and banner were squashed to their minimum height and their content spilled underneath. The header, banner and tab bar now keep their height and the screen scrolls inside its own area. The banner puts the step name on a second line instead of wrapping around "View".
- **Step 3 (ANM verifies visits), done. Two changes from the design, on the advisor's advice:**
  1. The phone does not hold the seeded visits (they exist only on the server), so ticks cannot live on the phone's saved visits. `/api/sync` now returns `reviews` = one entry per visit of this ASHA the register holds (not set aside): `{ id, visitDate, verified, sentBack }`. The phone keeps that list in `shared.ts` (persisted like women and notes), and `visits.ts` is untouched (so `updatedAt` and `syncState` cannot move). The Dashboard counts from that list, so "This month: n visits · v verified" shows even when the phone holds no visits. For ASHA 1101 after the seed that is 1 visit this month (Pooja, 3 Dec; Sunita's is 23 Nov).
  2. **"The ASHA edits that visit and saves again → the ANM sees it unverified" is not demoable:** the app has no edit flow (`saveVisit` always makes a new record). The rule is covered by `tests/registry.test.ts` (re-send the same copy: still verified; newer `updatedAt`: not) and by the live Supabase check.
  - Also: every writer of `review` now merges (`keep` used to replace it and would have wiped a verification); times are compared as moments (Supabase returns `+00:00`); a verified visit can still be sent back; the Send back note box is its own small form because the existing note box only exists inside the mismatch box. Checked in the browser (file register): Verify all clean visits (3) → ✓ on the ANM list, dashboard "1 verified by ANM" within the sync interval, Logbook tick; Send back with a note → bell 1, "1 sent back by the ANM: tap to see" opens the note, Logbook shows the note on the visit.
