# Plan: the SOS hears any emergency, not just a few words

Status: done
Approved by the user: 13 Dec 2026, 12:30, at the finale
Branch: `finals-day` (the user merges it to `main` themselves)
Time box: about 50 min of build. **Cut order if short:** step 6, then step 5, then step 4 (Marathi). Steps 1–3 are the point.

## Ground rules

- **Preflight gate (blocking):** if any other file in `plans/` has `Status: in progress`, **stop and tell the user**. It may still be running in another conversation in this same folder and branch; two sessions editing `App.tsx` at once will clash. Only continue when every older plan is `done`, or when the user says so.
- Sonnet builds; the Opus advisor is on. Call it before step 2 and before you report done.
- Work in `C:\Vanshdeep\pers\bolo\bolo` on `finals-day`. Never switch branches, merge, or push to `main`. Commit after each step that passes its check; push `finals-day` at the end.
- **No Gemini.** Everything here is the rules engine, which works offline. New strings get `en` and `hi` in `src/data/extraSource.ts` / `src/data/source.ts` and `mr` in `src/data/translations/mr.json`, written by hand.
- **Clinical wording stays "decision support, to be reviewed by a doctor"**, as in `src/domain/emergency.ts`. Don't diagnose; name the sign and the action.
- Tick steps off here; set `Status:` to `in progress` now and `done` at the end. A check that can't be fixed in 15 minutes gets a note and is skipped.

## Why (what was found, 12:27)

The rule parser was run on sample sentences:

| Said | Detected today | Should be |
|---|---|---|
| `pet mein dard`, `stomach ache` | nothing | stomach pain (today; severe → now) |
| `behosh ho gayi` | nothing | fainted (now) |
| `saans phool rahi` | nothing | breathlessness (now) |
| `paani aa raha hai` | nothing | water leaking (now) |
| `bukhar hai` | fever, but fever raises **no** level | fever (today; high → now) |
| `no bleeding` | **bleeding** (false emergency) | nothing |
| `bukhar nahi hai` | **fever** (wrong) | nothing |

Causes:
- `abdominal_pain`, `leaking_fluid` and `breathlessness` are already in `DANGER_SYMPTOMS` and `NOW_CODES` (`src/domain/dangerRules.ts`, `src/domain/emergency.ts`), but `SYMPTOM_PHRASES` (`src/data/glossary.ts`) has **no phrases** for them; only Gemini could fill them, and Gemini is out of quota. `jaundice` has no phrases either.
- `fever` and `swelling` are heard but are in neither level list.
- **Symptoms ignore negation:** `NEGATIONS` in `src/engine/parser.ts` is used only for the caesarean question. Adding more phrases without fixing this multiplies false emergencies, so it goes first.
- No Marathi symptom phrases at all.

Sources for the levels below: the MCP card ("take the pregnant woman to the hospital immediately" for danger signs, including high fever and the water bag bursting without labour pains), the safe motherhood booklet (excessive vomiting, fainting, continuous abdominal pain), and the WHO danger-sign list (bleeding, fits, severe headache with blurred vision, fever and too weak to get out of bed, severe abdominal pain, fast or difficult breathing).

## The levels (what the user saw and approved)

**Now: emergency, offer the SOS at once**
- bleeding (`bleeding`), fits (`convulsions`), severe headache (`severe_headache`), blurred vision (`blurred_vision`), baby moving less or not at all (`reduced_fetal_movement`): existing, unchanged
- severe or continuous stomach pain (`abdominal_pain`)
- water leaking or the water bag burst (`leaking_fluid`)
- difficulty breathing (`breathlessness`)
- **new** fainted or unconscious (`fainting`)
- **new** high fever, or fever with chills / too weak to get up, or a spoken temperature of 102 °F (38.9 °C) or more (`high_fever`)
- **new** vomiting everything, can't keep food or water down (`severe_vomiting`)
- **new** a fall or a blow to the belly (`fall_injury`)
- **new** labour pains before the 9th month, or when the month isn't known (`preterm_labour`)
- **new** chest pain (`chest_pain`)

**Today: see the PHC today (the existing "refer today" card)**
- **new** stomach ache without "severe / continuous" (`abdominal_pain_mild`)
- `fever` (moved into the today list)
- **new** vomiting, not severe (`vomiting`)
- `swelling` of face or hands (moved into the today list; with raised BP the existing BP rules already escalate)
- `jaundice` (moved into the today list; phrases added)
- **new** dizziness without fainting (`dizziness`)

**Not an SOS by itself: a vague concern → one quick question**
- "bimar hai", "tabiyat kharab", "theek nahi lag raha", "unwell", "not feeling well", "बीमार", "तबीयत खराब", "बरं नाही", "आजारी" → the app asks "What is happening? Any of these?" with chips: Bleeding · Fits · Fever · Fainted · Severe pain · Breathing trouble · Baby not moving · Water leaking. The chip sends the matching phrase through the normal path, so the same rules decide.

---

## Steps

### 0. Preflight (5 min)
- [x] The gate above passes (no other plan `in progress`; the 1100 and 1145 plans are done).
- [x] `git branch --show-current` is `finals-day`; `npm test` and `npm run build` pass (413 tests before).
- [x] `grep -rn "breathlessness" src server tests` and list every hit here (done: `Dashboard.tsx:46`, `source.ts` reason.* and sym.* en/hi, `dangerRules.ts`, `emergency.ts`, `schema.ts` SYMPTOM_VALUES, `types.ts`, `server/gemini.ts`, `tests/schema.test.ts`; plus `mr.json`): each is a list or label the new codes must join (expect `src/domain/types.ts` `Symptom`, `src/data/glossary.ts`, `src/domain/dangerRules.ts`, `src/domain/emergency.ts`, `src/data/source.ts` labels, `src/components/Dashboard.tsx`, `src/domain/schema.ts`, `server/gemini.ts`).

### 1. Negation for symptoms (10 min) — DONE (`src/engine/symptoms.ts`; commit `Parser: a negated symptom doesn't count`)
In `src/engine/parser.ts`, in the symptoms pass (around the `for (const [sym, phrases] of SYMPTOM_PHRASES)` loop):
- A matched symptom is **cancelled** when a negation word (`NEGATIONS`: no, not, nahi, nahin, never, without, none, नहीं, ना; add Marathi नाही) sits within **2 tokens before or after the matched phrase**, without crossing a clause break (comma, full stop, "aur", "and", "but", "lekin", "पण", "और").
- A negation word **inside** the matched phrase is part of the phrase and does not cancel it: `hilta nahi`, `baby not moving`, `bachcha nahi hil*`, `saans nahi aa rahi` must still trigger.
- If a vague-concern phrase (step 3) matched, ignore a `none` match (so "sab theek nahi" is not "no complaints").

**Check:** tests (new file `tests/emergencyPhrases.test.ts`, started here): `no bleeding` → no symptom; `bukhar nahi hai` → none; `khoon nahi aaya, bukhar hai` → fever only; `baby not moving` → reduced_fetal_movement; `bachcha hilta nahi` → reduced_fetal_movement; `koi dikkat nahi` → none. The full suite passes. Commit: `Parser: a negated symptom doesn't count`.

### 2. Phrases and levels (20 min) — DONE (commit `Danger signs: many more phrases, severity split, new emergency signs`; 503 tests; see session notes)

Call the advisor before starting.

- **Types:** add the new codes to `Symptom` in `src/domain/types.ts`: `fainting`, `high_fever`, `severe_vomiting`, `vomiting`, `fall_injury`, `preterm_labour`, `chest_pain`, `abdominal_pain_mild`, `dizziness`.
- **Levels:** `NOW_CODES` gains `fainting`, `high_fever`, `severe_vomiting`, `fall_injury`, `preterm_labour`, `chest_pain`. `TODAY_CODES` gains `fever`, `abdominal_pain_mild`, `vomiting`, `swelling`, `jaundice`, `dizziness`. `DANGER_SYMPTOMS` in `dangerRules.ts` gains every one of these so they become referral reasons. Update the comment at the top of `emergency.ts`.
- **Phrases** in `SYMPTOM_PHRASES` (`src/data/glossary.ts`), English, Hindi in Latin and Devanagari. **Every phrase must start with the symptom word**, never a filler like "she", "has", "ho", because each phrase's first word becomes a word that ends a spoken name (`SYMPTOM_FIRST_WORDS`). Examples to include (extend sensibly):
  - abdominal_pain (severe): `tez pet dard`, `bahut pet dard`, `pet mein tez dard`, `pet dard ruk nahi*`, `severe stomach pain`, `severe abdominal pain`, `stomach pain continuous`, `तेज पेट दर्द`, `बहुत पेट दर्द`
  - abdominal_pain_mild: `pet dard`, `pet mein dard`, `pet me dard`, `stomach ache`, `stomach pain`, `abdominal pain`, `पेट दर्द`, `पेट में दर्द`. **Severity rule:** if `abdominal_pain` matched, drop `abdominal_pain_mild`. Same pattern for `high_fever` over `fever` and `severe_vomiting` over `vomiting`.
  - leaking_fluid: `paani aa*`, `paani gir*`, `paani beh*`, `thaili phat*`, `water broke`, `water leaking`, `leaking water`, `पानी आ*`, `पानी गिर*`, `थैली फट*`
  - breathlessness: `saans phool*`, `saans nahi aa*`, `saans lene mein*`, `saans ki takleef`, `breathless*`, `difficulty breathing`, `can't breathe`, `सांस फूल*`, `सांस नहीं`, `सांस लेने में`
  - fainting: `behosh`, `behoshi`, `chakkar kha ke gir*`, `chakkar aa ke gir*`, `faint*`, `unconscious`, `passed out`, `बेहोश*`, `चक्कर आकर गिर*`
  - high_fever: `tez bukhar`, `bahut bukhar`, `bukhar ke saath kapkapi`, `bukhar ke saath kamzori`, `high fever`, `fever with chills`, `तेज बुखार`, `बहुत बुखार`; plus a number rule: a temperature after `bukhar|fever|temperature|tapman|taap|ताप|बुखार` of ≥ 102 (°F) or ≥ 38.9 (°C, when the number is under 45) → `high_fever`; 99–101.9 °F / 37.5–38.8 °C → `fever`. This sets the symptom only; no new form field.
  - severe_vomiting: `ulti ruk nahi*`, `bahut ulti`, `kuch nahi pach*`, `kuch bhi ulti`, `vomiting everything`, `can't keep food`, `can't keep water`, `उल्टी रुक नहीं`, `बहुत उल्टी`
  - vomiting: `ulti`, `ultiyan`, `vomit*`, `उल्टी`
  - fall_injury: `gir gayi`, `gir gai`, `fall`, `fell`, `pet par chot`, `chot lagi`, `injury`, `गिर गई`, `चोट लगी`. (`gir gayi` alone is a fall; `chakkar … gir` is caught as fainting first.)
  - preterm_labour: `dard shuru`, `labour pain*`, `labor pain*`, `contraction*`, `prasav pida`, `प्रसव पीड़ा`, `दर्द शुरू`. In `evaluateDanger`, keep it as `preterm_labour` when `gestationMonth` is null or < 9; at month 9 it is not a danger reason (normal labour, handled by the ASHA's delivery plan).
  - chest_pain: `seene mein dard`, `chhati mein dard`, `chest pain`, `सीने में दर्द`, `छाती में दर्द`
  - dizziness: `chakkar`, `chakkar aa*`, `dizzy`, `dizziness`, `चक्कर`
  - jaundice: `peeliya`, `jaundice`, `aankhen peeli`, `पीलिया`, `आंखें पीली`. Check this doesn't collide with `peeli` under `looks_anaemic`; make `peeliya` win.
  - swelling: unchanged phrases (already present).
- **Labels:** every new code needs a label wherever existing codes have one: the danger/reason labels in `src/data/source.ts` (`en`, `hi`), the SOS card and call script signs, the ANM SOS card, the record panel and `Dashboard.tsx`. Find them from the step 0 grep. Also add the codes to the symptom enum in `server/gemini.ts` so Gemini doesn't drop them once quota returns (not needed for the demo).
- The spoken danger line already says "emergency: take her to the hospital now" for now-codes (`dangerNow`) and "PHC today" for today-codes; check both read naturally for the new signs.

**Check:** the table test covers at least two phrases per code, the severity rules (`pet dard` → today, `tez pet dard` → now; `bukhar` → today, `bukhar 103` → now, `bukhar 101` → today; `ulti` → today, `ulti ruk nahi rahi` → now), preterm (`dard shuru` with month 7 → now, month 9 → nothing), and non-emergencies that must stay quiet: `BP 120 by 80`, `Hb 11`, `naam Sunita`, `sab theek hai`, `wajan 60 kilo`. The full suite passes, especially the name-capture tests in `tests/parser.test.ts`. Commit: `Danger signs: many more phrases, severity split, new emergency signs`.

### 3. Vague concern → one quick question (10 min) — DONE (commit `Vague concern asks one danger question`; the "sab theek nahi hai" fix in `sosVoice.ts` is in the same commit)
- In `src/data/glossary.ts`, a new list `CONCERN_PHRASES` (en, hi Latin and Devanagari, mr): `bimar`, `beemar`, `tabiyat kharab`, `tabiyat theek nahi`, `theek nahi lag raha`, `achha nahi lag raha`, `unwell`, `not feeling well`, `feeling sick`, `बीमार`, `तबीयत खराब`, `ठीक नहीं लग रहा`, `बरं नाही`, `आजारी`, `बरे वाटत नाही`. The parser sets `concern: true` on `Extracted` (add the field) when one matches. Note that `theek nahi` contains a negation; the concern phrase is matched as a whole first.
- In `src/engine/conversation.ts`: when `concern` is set and the same answer gave **no** danger symptom, say the triage question (new string `ask.triage`: "What is happening to her? Say it, or tap one:") and keep asking the current question afterwards as usual. Don't change `Asking`.
- In `src/engine/quickReplies.ts`: after a concern, show chips for Bleeding · Fits · Fever · Fainted · Severe pain · Breathing trouble · Baby not moving · Water leaking. Each chip sends a phrase the parser already maps (for example `khoon aa raha hai`, `tez pet dard`, `behosh ho gayi`), so the normal rules and the SOS offer take over.

**Check:** typing `tabiyat kharab hai` shows the question and the chips and raises no SOS; tapping Fainted raises the "emergency now" offer; `tabiyat kharab hai, khoon aa raha hai` goes straight to the emergency offer without the question. Tests for the parser flag and the conversation reply. Commit: `Vague concern asks one danger question`.

### 4. Marathi (10 min) — DONE (commit `Danger signs in Marathi`; mr labels were added in step 2)
- Marathi phrases for every code and for the concern list, in Devanagari, in the same lists: for example `रक्तस्राव`, `रक्त जात आहे` (bleeding), `झटके`, `फिट` (fits), `ताप` (fever), `खूप ताप` (high fever), `पोटात दुखते`, `पोट दुखते` (stomach ache), `पोटात खूप दुखते` (severe), `बेशुद्ध` (fainting), `उलटी`, `उलट्या` (vomiting), `सतत उलट्या` (severe vomiting), `धाप लागते`, `श्वास घेता येत नाही` (breathlessness), `पाणी जात आहे`, `पिशवी फुटली` (water), `पडली` (fall), `बाळ हालचाल कमी`, `बाळ हलत नाही` (baby), `छातीत दुखते` (chest pain), `चक्कर` (dizziness), `कावीळ` (jaundice), `डोके खूप दुखते` (severe headache), `अंधुक दिसते` (blurred vision).
- Marathi labels for the new codes in `mr.json`.

**Check:** table-test rows for at least eight Marathi phrases; with the language menu on Marathi, `तिला खूप ताप आहे` raises the emergency offer with Marathi labels. Commit: `Danger signs in Marathi`.

### 5. More ways to ask for the SOS directly (5 min) — DONE (commit `More ways to ask for emergency help`)
- Extend `SOS_WORDS` in `src/App.tsx` with explicit requests: `ambulance bulao`, `ambulance chahiye`, `hospital le jao`, `aspatal le jao`, `jaldi aao`, `serious hai`, `gambhir`, `एम्बुलेंस बुलाओ`, `अस्पताल ले जाओ`, `गंभीर`, `रुग्णवाहिका`, `दवाखान्यात न्या`. Move the regex into `src/domain/emergency.ts` as an exported constant and test it there (keep `emergency`, `sos`, `madad`, `bachao` and the existing Devanagari words).

**Check:** each new phrase starts the SOS in a test; `BP 120 by 80` and `naam Sunita` don't. Commit: `More ways to ask for emergency help`.

### 6. Demo phrase list (5 min) — DONE (`finals-plan.md`, "Emergency phrases that work offline")
- Add a short section to `finals-plan.md`: "Emergency phrases that work offline", listing a few per level in Hindi, English and Marathi, for the user to use on stage, and the vague-concern example.

### 7. Finish (5 min)
- [x] `npm test` and `npm run build` pass (594+ tests).
- [x] Set `Status: done`, commit, `git push origin finals-day`.
- [ ] Call the advisor, then tell the user what now triggers the SOS, what only asks a question, what was skipped, and three phrases to say on stage.

---

## Session notes (13 Dec, 12:35 to 13:00)

- **Steps 1–6 done.** What now raises an SOS, what only asks a question, and what was skipped:
  - **Now (emergency offer):** bleeding, fits, severe headache, blurred vision, baby moving less, severe or continuous stomach pain, water leaking, difficulty breathing, fainting, high fever (words, or 102 °F / 38.9 °C and above), vomiting everything, a fall or blow to the belly, labour pains before the 9th month (or month unknown), chest pain.
  - **Today (see the PHC today):** stomach ache, fever (99 to 101.9 °F / 37.5 to 38.8 °C counts too), vomiting, swelling, jaundice, dizziness.
  - **Only a question:** a vague worry ("tabiyat kharab", "unwell", "बरं नाही"): "What is happening to her?" with eight chips. A normal temperature ("bukhar 37.2") and negated signs ("no bleeding", "bukhar nahi hai") raise nothing.
- **Changes beyond the plan, from the advisor's checklist:** new codes are in `SYMPTOM_VALUES` (the form would have dropped them); a test fails if a symptom or level code lacks a label in English, Hindi or Marathi; the Dashboard's reason list now follows `NOW_CODES`/`TODAY_CODES`; severity suppression covers more than the three pairs (fainting drops dizziness and fall, jaundice drops "looks anaemic"); "sir dard shuru hua" is not labour; "sab theek nahi hai" is a worry, not "no complaints", and does not close an open emergency; the temperature rule is tested with the form asking for BP and for Hb.
- **A slip, caught and fixed:** a helper put the Marathi "none" phrases into the Td-dose list, so "सर्व ठीक" would have read as a Td count. Fixed; `tests/emergencyPhrases.test.ts` now checks the Td answers are unchanged.
- **Found in the browser, not by the unit tests:** with the AI helper answering (Gemini quota is back), it adds the milder "fever" next to the parser's "high fever", and the two readings were merged without the severity rule. The rule now applies where readings merge into the visit (`src/domain/symptomRules.ts`, used by `schema.ts`); tested.
- **Existing test changed on purpose:** `tests/dangerRules.test.ts` assumed fever and swelling are not referral reasons; they now mean "see the PHC today".
- **Checked in the browser (file register):** "tabiyat kharab hai" → question + eight chips, no SOS; the Fainted chip → "She fainted" emergency offer; with an emergency open "रुग्णवाहिका आली" marks Help arrived (one card, no second SOS); with the form on Marathi "तिला खूप ताप आहे" → offer in Marathi with only "खूप ताप".
- **Skipped / known:** the reply language still follows how she speaks (typed Marathi is detected as Hindi), so some replies come back in Hindi while the cards are Marathi; the other nine languages have no emergency phrases or labels beyond English fallback; thresholds and wording are decision support to be reviewed by a doctor.
- **Last checks (advisor):** the direct-request words (`ambulance bulao`, `gambhir`, `रुग्णवाहिका`, `madad`…) now respect negation through `asksForHelp` in `emergency.ts` ("koi gambhir baat nahi", "गंभीर नहीं है", "madad nahi chahiye", "रुग्णवाहिका नको" raise nothing; "madad karo nahi to…" still does), and "sir mein dard shuru hua" is not labour. `applySosSpeech` still runs before this check.
- **Broad phrases the plan asked for, which may over-trigger:** "chot lagi" (an injury to a hand counts) and "gir gayi" both count as a fall, which is "now". Watch for this on stage.
- **The AI helper is answering again** (`/api/extract` returned 200 during the checks). Its readings are merged with the rules, so on stage results can differ slightly from the offline list in `finals-plan.md`; that list is what works with Wi-Fi off.
- **Found by the user at 13:03 (screenshot):** the ASHA said "Ok, the patient has been released by the doctor and he says that she is now out of danger". It was not recognised as an emergency status, went to the visit form, and the emergency stayed open, so the ANM register kept showing "Left for hospital". Now "released", "out of danger" ("khatre se bahar", "खतरे से बाहर", "धोक्याबाहेर"), "no danger" and "doctor checked her" are recognised (the first is an outcome: treated, sent home, with the usual confirm tap; "out of danger" alone asks how it ended). "not out of danger" and "she is in danger" are not. Checked in the demo: the sentence brings up the close question; after Yes the ANM register showed "Emergency handled" about 2 s later (it polls every 3 s) and the ASHA's form resumed.
