// Builds Bolo-Register-Pitch-Deck.pptx (6 slides). Run: node build-deck.cjs
// To add the hackathon name or the live link, set HACKATHON / LIVE_LINK below and run again.
const path = require("path");
const pptxgen = require("pptxgenjs");
const { applyTheme } = require("./apply_theme.js");

const HACKATHON = ""; // e.g. "Submission for <hackathon name>"
const LIVE_LINK = ""; // e.g. "bolo.vercel.app"
const REPO = "github.com/Van5hdeep/bolo";
const OUT = path.join(__dirname, "..", "Bolo-Register-Pitch-Deck.pptx");

const THEME = {
  name: "Bolo Register",
  headFontFace: "Calibri",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "13201E", // ink
    lt1: "FFFFFF",
    dk2: "07403E", // deep teal (cover)
    lt2: "EEF2F1", // page background
    accent1: "0B5754", // brand teal
    accent2: "F1B22E", // marigold, the one accent
    accent3: "5D6E6A", // muted text
    accent4: "E1EFED", // teal tint
    accent5: "B3261E", // danger red
    accent6: "84500A", // amber text
    hlink: "0B5754",
    folHlink: "5D6E6A",
  },
};

const pres = new pptxgen();
pres.layout = "LAYOUT_16x9"; // 10 x 5.625 in
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "Bolo Register: pitch deck";
pres.author = "Vanshdeep Mishra";
pres.company = "Bolo Register";
const C = pres.SchemeColor;

const LINE = "D6DEDB";
const M = 0.5; // page margin

// ---------- layouts ----------
pres.defineSlideMaster({
  title: "COVER",
  background: { color: C.text2 },
  objects: [],
});
pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: C.background2 },
  objects: [
    {
      text: {
        text: "Bolo Register   |   Vanshdeep Mishra",
        options: { x: M, y: 5.22, w: 5, h: 0.25, fontSize: 10, color: C.accent3, margin: 0, valign: "middle" },
      },
    },
  ],
  slideNumber: { x: 9.0, y: 5.22, w: 0.5, h: 0.25, fontSize: 10, color: C.accent3, align: "right" },
});

// ---------- helpers ----------
function logo(slide, x, y, s, inverted) {
  const k = s / 40;
  const tile = inverted ? C.background1 : C.accent1;
  const stroke = inverted ? C.accent1 : C.background1;
  slide.addShape(pres.ShapeType.roundRect, { x, y, w: s, h: s, rectRadius: 9 * k, fill: { color: tile }, line: { color: tile, width: 0 }, objectName: "Logo tile" });
  const bar = (bx, by, bw, bh, color, name) =>
    slide.addShape(pres.ShapeType.roundRect, { x: x + bx * k, y: y + by * k, w: bw * k, h: bh * k, rectRadius: 1.7 * k, fill: { color }, line: { color, width: 0 }, objectName: name });
  bar(8, 10.5, 24, 3.4, stroke, "Logo headline stroke");
  bar(9.6, 12, 3.4, 9, stroke, "Logo stroke 1");
  bar(15.2, 12, 3.4, 15, stroke, "Logo stroke 2");
  bar(20.8, 12, 3.4, 21, C.accent2, "Logo stroke 3 (voice)");
  bar(26.4, 12, 3.4, 11, stroke, "Logo stroke 4");
}

function card(slide, x, y, w, h, name, opts = {}) {
  slide.addShape(pres.ShapeType.roundRect, {
    x, y, w, h, rectRadius: 0.08,
    fill: { color: opts.fill || C.background1 },
    line: opts.noLine ? { color: opts.fill || C.background1, width: 0 } : { color: opts.line || LINE, width: 0.75 },
    objectName: name,
  });
}

function txt(slide, text, x, y, w, h, o = {}) {
  slide.addText(text, Object.assign({ x, y, w, h, margin: 0, isTextBox: true, valign: "top", fontFace: "Calibri", color: C.text1, fontSize: 14 }, o));
}

function title(slide, text) {
  txt(slide, text, M, 0.4, 9, 0.7, { fontSize: 32, bold: true, valign: "middle", objectName: "Title" });
}

// ---------- slide 1: cover ----------
{
  const s = pres.addSlide({ masterName: "COVER" });
  logo(s, 0.7, 0.95, 1.3, true);
  txt(s, "Bolo Register", 2.3, 0.95, 7, 1.3, { fontSize: 54, bold: true, color: C.background1, valign: "middle", objectName: "Product name" });
  txt(s, "Record an antenatal home visit by speaking.", 0.7, 2.65, 8.6, 0.5, { fontSize: 24, color: C.accent4, objectName: "Tagline" });
  txt(s, "A voice-first visit register for ASHA workers. Hindi, English, or both in one sentence.", 0.7, 3.2, 8.2, 0.4, { fontSize: 16, color: C.accent4, objectName: "Subline" });
  txt(s, "Vanshdeep Mishra", 0.7, 4.3, 8, 0.45, { fontSize: 24, bold: true, color: C.background1, objectName: "Presenter" });
  if (HACKATHON) txt(s, HACKATHON, 0.7, 4.8, 8.6, 0.35, { fontSize: 16, color: C.accent2, objectName: "Hackathon" });
  s.addNotes("Bolo Register lets an ASHA worker record an antenatal home visit by talking instead of filling forms. I am Vanshdeep Mishra, and I built it for this hackathon.");
}

// ---------- slide 2: problem ----------
{
  const s = pres.addSlide({ masterName: "CONTENT" });
  title(s, "Every home visit is written twice");
  // stat card
  card(s, M, 1.35, 3.0, 3.3, "Stat card", { fill: C.accent1, noLine: true });
  txt(s, "About", 0.8, 1.7, 2.4, 0.3, { fontSize: 14, color: C.accent4 });
  txt(s, "10 lakh", 0.8, 2.0, 2.4, 0.9, { fontSize: 54, bold: true, color: C.accent2, valign: "middle", fit: "shrink" });
  txt(s, "ASHA workers, often the first person from the health system a pregnant woman meets.", 0.8, 3.05, 2.4, 1.4, { fontSize: 14, color: C.background1 });
  // three boxes
  const rows = [
    ["Written on paper first", "Details go into paper registers and diaries at the home."],
    ["Typed in again later", "The same facts go into portals and apps, often on her own phone."],
    ["What it costs", "Women are registered late, and her time goes to forms."],
  ];
  rows.forEach(([h, b], i) => {
    const y = 1.35 + i * 1.15;
    card(s, 3.8, y, 5.7, 1.0, `Problem box ${i + 1}`);
    txt(s, h, 4.05, y + 0.14, 5.2, 0.3, { fontSize: 18, bold: true, color: C.accent1 });
    txt(s, b, 4.05, y + 0.5, 5.2, 0.45, { fontSize: 14, color: C.text1 });
  });
  txt(s, "Sources: NHM (June 2024), Newlines Magazine, ORF, BMJ Open.", M, 4.8, 9, 0.25, { fontSize: 10, color: C.accent3, objectName: "Sources" });
  s.addNotes("About ten lakh ASHA workers. Today a visit is written on paper, then typed again into portals. Studies in Madhya Pradesh and Rajasthan link late online registration of pregnant women to slow paper-to-digital transfer. The fix has to happen at the moment of the visit.");
}

// ---------- slide 3: users ----------
{
  const s = pres.addSlide({ masterName: "CONTENT" });
  title(s, "Three people depend on one record");
  const cols = [
    ["THE USER", "ASHA worker", "Visits homes with a low-cost Android phone. Types little Devanagari, prefers to speak and listen. Network is patchy."],
    ["THE REVIEWER", "ANM", "Checks records on field visits and submits them upward. Needs entries that are complete and consistent."],
    ["THE BENEFICIARY", "Pregnant woman", "Gets danger signs, such as high BP or severe anaemia, caught during the visit and a same-day referral to the PHC."],
  ];
  const w = (9 - 0.4) / 3;
  cols.forEach(([tag, name, body], i) => {
    const x = M + i * (w + 0.2);
    card(s, x, 1.35, w, 2.45, `User card ${i + 1}`);
    txt(s, tag, x + 0.25, 1.55, w - 0.5, 0.25, { fontSize: 12, bold: true, color: C.accent3, charSpacing: 1 });
    txt(s, name, x + 0.25, 1.88, w - 0.5, 0.4, { fontSize: 22, bold: true, color: C.accent1 });
    txt(s, body, x + 0.25, 2.45, w - 0.5, 1.55, { fontSize: 14, color: C.text1 });
  });
  card(s, M, 4.0, 9, 0.62, "Design rules strip", { fill: C.accent4, noLine: true });
  txt(s, [
    { text: "Design rules   ", options: { bold: true, color: C.accent1 } },
    { text: "Hold to talk. Large type. Every spoken reply also shows on screen.", options: { color: C.text1 } },
  ], 0.75, 4.0, 8.5, 0.62, { valign: "middle" });
  s.addNotes("The ASHA worker is the user. The ANM reviews and submits her records. The pregnant woman benefits when a danger sign is caught during the visit. Every design choice follows the ASHA worker's phone, language and habits.");
}

// ---------- slide 4: product ----------
{
  const s = pres.addSlide({ masterName: "CONTENT" });
  title(s, "She speaks, the record fills itself");
  // record card (what the screen shows)
  card(s, M, 1.35, 4.4, 3.56, "Record card");
  txt(s, "Sunita Devi · Ward 4", 0.75, 1.5, 3.9, 0.3, { fontSize: 16, bold: true });
  txt(s, "Antenatal visit, after one spoken sentence", 0.75, 1.82, 3.9, 0.22, { fontSize: 10, color: C.accent3 });
  const rows = [
    ["Month", "7", "", null],
    ["BP", "130/90", "High", "B3261E"],
    ["Hb", "—", "Asked next", "84500A"],
    ["TT doses", "2", "", null],
    ["Iron tablets", "Finished", "", null],
    ["Symptoms", "Looks anaemic", "", null],
  ];
  rows.forEach(([l, v, st, col], i) => {
    const y = 2.18 + i * 0.34;
    s.addShape(pres.ShapeType.line, { x: 0.75, y, w: 3.9, h: 0, line: { color: LINE, width: 0.5 }, objectName: `Row divider ${i + 1}` });
    txt(s, l, 0.75, y + 0.05, 1.25, 0.26, { fontSize: 14, color: C.accent3, valign: "middle" });
    txt(s, v, 2.0, y + 0.05, 1.6, 0.26, { fontSize: 14, bold: true, valign: "middle" });
    if (st) txt(s, st, 3.5, y + 0.05, 1.15, 0.26, { fontSize: 14, bold: true, color: col, align: "right", valign: "middle" });
  });
  s.addShape(pres.ShapeType.roundRect, { x: 0.75, y: 4.3, w: 3.9, h: 0.42, rectRadius: 0.06, fill: { color: "FCE9E7" }, line: { color: "F0B9B3", width: 0.75 }, objectName: "Danger banner" });
  txt(s, "BP high: send her to the PHC today", 0.75, 4.3, 3.9, 0.42, { fontSize: 14, bold: true, color: "B3261E", align: "center", valign: "middle" });
  // steps
  const steps = [
    ["Speak", "Hold the button. Hindi, English, or both."],
    ["Understand", "Speech becomes fields. Nothing is guessed."],
    ["Check", "Danger signs are flagged by fixed rules."],
    ["Confirm", "She hears it read back, then presses Save."],
  ];
  steps.forEach(([h, b], i) => {
    const y = 1.35 + i * 0.92;
    card(s, 5.1, y, 4.4, 0.8, `Step card ${i + 1}`);
    s.addShape(pres.ShapeType.ellipse, { x: 5.3, y: y + 0.2, w: 0.4, h: 0.4, fill: { color: C.accent1 }, line: { color: C.accent1, width: 0 }, objectName: `Step number ${i + 1}` });
    txt(s, String(i + 1), 5.3, y + 0.2, 0.4, 0.4, { fontSize: 14, bold: true, color: C.background1, align: "center", valign: "middle" });
    txt(s, h, 5.9, y + 0.1, 3.4, 0.3, { fontSize: 16, bold: true, color: C.accent1 });
    txt(s, b, 5.9, y + 0.4, 3.45, 0.35, { fontSize: 14 });
  });
  s.addNotes("This is the real record screen. She says one sentence: name, ward, month, BP, TT, iron. The form fills, the BP of 130 over 90 triggers a referral warning from fixed rules, and the app asks for the missing Hb. Then it reads everything back and she presses Save.");
}

// ---------- slide 5: dependencies ----------
{
  const s = pres.addSlide({ masterName: "CONTENT" });
  title(s, "Four dependencies, four fallbacks");
  const heads = [["Depends on", 0.75, 2.3], ["Why it matters", 3.15, 3.2], ["If it is missing", 6.55, 2.85]];
  heads.forEach(([t, x, w]) => txt(s, t.toUpperCase(), x, 1.3, w, 0.25, { fontSize: 11, bold: true, color: C.accent3, charSpacing: 1 }));
  const rows = [
    ["Speech service", "Turns her voice, Hindi and English mixed, into text.", "Chrome speech recognition, or typing."],
    ["Language model", "Optional. Reads other Indian languages.", "Built-in rules handle Hindi and English."],
    ["Phone and data", "An Android phone with Chrome, and data for server speech.", "Typed entry works in any browser."],
    ["Health system", "The ANM must accept the record.", "Records stay on the phone for now."],
  ];
  rows.forEach(([a, b, c], i) => {
    const y = 1.6 + i * 0.82;
    card(s, M, y, 9, 0.72, `Dependency row ${i + 1}`);
    txt(s, a, 0.75, y, 2.3, 0.72, { fontSize: 16, bold: true, color: C.accent1, valign: "middle" });
    txt(s, b, 3.15, y, 3.2, 0.72, { fontSize: 14, valign: "middle" });
    txt(s, c, 6.55, y, 2.85, 0.72, { fontSize: 14, valign: "middle" });
  });
  txt(s, [
    { text: "Status: ", options: { bold: true, color: C.accent1 } },
    { text: "prototype works, 271 tests pass. Not yet done: real-phone Hindi test, native review of translations.", options: { color: C.text1 } },
  ], M, 4.85, 9, 0.25, { fontSize: 11 });
  s.addNotes("Each dependency has a fallback, so the app never stops working. Without any keys it runs on the built-in parser and typed input. What is not done yet: testing Hindi speech on a real phone, and having native speakers review the machine translations.");
}

// ---------- slide 6: launch plan ----------
{
  const s = pres.addSlide({ masterName: "CONTENT" });
  title(s, "Launch plan: pilot, district, state");
  const phases = [
    ["PHASE 1", "Pilot", "50 ASHA workers in one block for three months, checked against ANM spot checks."],
    ["PHASE 2", "District", "Extend across the district. Add newborn and immunisation visits."],
    ["PHASE 3", "State", "Connect to the state's RCH records so nothing is typed twice."],
  ];
  const w = (9 - 0.4) / 3;
  phases.forEach(([tag, name, body], i) => {
    const x = M + i * (w + 0.2);
    card(s, x, 1.35, w, 1.95, `Phase card ${i + 1}`);
    txt(s, tag, x + 0.25, 1.52, w - 0.5, 0.25, { fontSize: 12, bold: true, color: C.accent3, charSpacing: 1 });
    txt(s, name, x + 0.25, 1.82, w - 0.5, 0.4, { fontSize: 22, bold: true, color: C.accent1 });
    txt(s, body, x + 0.25, 2.3, w - 0.5, 0.95, { fontSize: 14 });
  });
  txt(s, "Pilot targets", M, 3.5, 4, 0.3, { fontSize: 14, bold: true, color: C.accent3 });
  const targets = [
    ["90%", "visits entered the same day"],
    ["95%", "fields match ANM checks"],
    ["Half", "the time on records"],
  ];
  targets.forEach(([n, l], i) => {
    const x = M + i * (w + 0.2);
    card(s, x, 3.85, w, 1.05, `Target card ${i + 1}`, { fill: C.accent4, noLine: true });
    txt(s, n, x + 0.25, 3.85, 1.15, 1.05, { fontSize: 30, bold: true, color: C.accent1, valign: "middle", fit: "shrink" });
    txt(s, l, x + 1.4, 3.85, w - 1.55, 1.05, { fontSize: 14, valign: "middle" });
  });
  const links = [REPO && `Code: ${REPO}`, LIVE_LINK && `Live: ${LIVE_LINK}`].filter(Boolean).join("     ");
  txt(s, links, 4.9, 5.22, 4.0, 0.25, { fontSize: 10, color: C.accent3, align: "right", valign: "middle", objectName: "Links" });
  s.addNotes("Start with one block: fifty ASHA workers for three months, and compare their records with ANM spot checks. The targets are 90 percent of visits entered the same day, 95 percent of fields matching spot checks, and half the time on records. Then the district, then the state's RCH records.");
}

(async () => {
  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("Wrote", OUT);
})();
