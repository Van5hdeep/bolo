# Bolo Register: pitch deck plan

Deliverable: `Bolo-Register-Pitch-Deck.pptx` (6 slides, 16:9) plus a PDF export. Required by the hackathon: the problem, the users, what it depends on, the launch plan.

## What good decks do (from the research)

- One idea per slide; the title states the takeaway, not a topic label.
- About a third of every slide stays empty. Same title position, font and size on every slide.
- Short boxes of information instead of paragraphs and bullet lists.
- Start with the problem fast. Close with realistic next steps, not hype.
- Hackathon pitches are judged on a few minutes, so every slide must read in under 15 seconds.

## Design system

- Colours come from the product itself: deep teal `0B5754` (dominant), marigold `F1B22E` (one accent, used only for the voice stroke and key figures), off-white `EEF2F1` background, white containers, ink `13201E`. Red `B3261E` appears once: the BP warning in the product mock.
- Font: Calibri (ships with PowerPoint, so nothing breaks on another computer). Titles 32 pt bold, box headings 18 pt bold, box text 14 pt, captions 10 pt.
- No icons, no emoji, no photos, no accent lines under titles, no side stripes. The only graphic is the real Bolo logo (drawn as native shapes) and the product record card on slide 4.
- Every slide: title top-left at the same place, a 3 to 4 box layout, a small footer with the project name and slide number.

## Slide plan

| # | Message (title) | Content in boxes | Layout |
|---|---|---|---|
| 1 | Bolo Register | Logo, one-line promise ("Record a health visit by speaking."), Vanshdeep Mishra, hackathon line (added once known) | Dark teal, left-aligned, logo large |
| 2 | Every home visit is written twice | Stat box: about 10 lakh ASHA workers. Three boxes: written on paper first; typed into portals again; what that costs (late registration, her own phone and data) | One stat box left, three stacked boxes right |
| 3 | Built for the ASHA worker, used by the whole chain | Three boxes: ASHA worker (the user), ANM (reviews and submits), pregnant woman (gets danger signs caught at the visit). One strip below: design rules | Three equal columns |
| 4 | She speaks and the record fills itself | Left: the real record card (Sunita Devi, month 7, BP 130/90 flagged, Hb pending, TT 2, IFA finished). Right: four numbered steps (Speak, Understand, Check, Confirm) | Two columns |
| 5 | What it depends on, and what happens without it | Four rows, three columns each: dependency, why it matters, fallback if it is missing | Row table made of boxes |
| 6 | Launch plan: one block first, then the district | Three phases (Pilot, District, State) with scope; three success targets; repo link | Timeline across, targets below |

## Facts used, and where they come from

- About 10 lakh ASHAs: NHM figure, 10.29 lakh as of June 2024 (via Vikaspedia). Written as "about 10 lakh".
- Paper first, then portals: Newlines Magazine (2024 reporting on ASHA digital workload); ORF study of Madhya Pradesh registers vs the RCH portal; BMJ Open study (Madhya Pradesh and Rajasthan) linking late online registration to slow paper-to-digital transfer.
- Everything about the product comes from this repo (`planning.md`, change log, code). Test count is taken from a real run, not from the notes.
- Pilot size and targets (50 ASHAs, one block, 3 months; 90% same-day entries; 95% field match on ANM spot checks; half the time on records) are plan targets from `planning.md`, labelled as targets.
- Nothing is claimed that has not been done: the real-phone test is still pending and the deck says so on slide 5.

## Still needed from the owner

- Hackathon name (goes on slide 1).
- Live link, if the Vercel deploy is up (goes on slide 6).
