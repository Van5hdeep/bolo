// Builds Bolo-Register-Pitch-Deck.pptx (6 slides). Run: node build-deck.cjs
// To add the hackathon name or the live link, set HACKATHON / LIVE_LINK below and run again.
const path = require("path");
const pptxgen = require("pptxgenjs");
const { applyTheme } = require("./apply_theme.js");

const HACKATHON = "India Runs on Voice · Scaler × Wispr Flow · Round 2"; // e.g. "Submission for <hackathon name>"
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

// ---------- slide 3: solution ----------
{
  const s = pres.addSlide({ masterName: "CONTENT" });
  title(s, "The solution: she speaks, it fills in");
  txt(s, "Bolo Register lets an ASHA worker record an antenatal visit by speaking Hindi, English or both. The app fills the form, flags danger signs and reads the record back.", M, 1.1, 9, 0.6, { fontSize: 14, color: C.text1, objectName: "Solution summary" });
  const top = 1.85;
  card(s, M, top, 4.4, 3.1, "Record card");
  txt(s, "Sunita Devi · Ward 4", 0.75, top + 0.12, 3.9, 0.3, { fontSize: 16, bold: true });
  txt(s, "Example record after one spoken sentence", 0.75, top + 0.43, 3.9, 0.22, { fontSize: 10, color: C.accent3 });
  const rows = [
    ["Month", "7", "", null],
    ["BP", "130/90", "High", "B3261E"],
    ["Hb", "—", "Asked next", "84500A"],
    ["TT doses", "2", "", null],
    ["Iron tablets", "Finished", "", null],
    ["Symptoms", "Looks anaemic", "", null],
  ];
  rows.forEach(([l, v, st, col], i) => {
    const y = top + 0.7 + i * 0.3;
    s.addShape(pres.ShapeType.line, { x: 0.75, y, w: 3.9, h: 0, line: { color: LINE, width: 0.5 }, objectName: `Row divider ${i + 1}` });
    txt(s, l, 0.75, y + 0.03, 1.25, 0.25, { fontSize: 14, color: C.accent3, valign: "middle" });
    txt(s, v, 2.0, y + 0.03, 1.6, 0.25, { fontSize: 14, bold: true, valign: "middle" });
    if (st) txt(s, st, 3.5, y + 0.03, 1.15, 0.25, { fontSize: 14, bold: true, color: col, align: "right", valign: "middle" });
  });
  s.addShape(pres.ShapeType.roundRect, { x: 0.75, y: top + 2.58, w: 3.9, h: 0.4, rectRadius: 0.06, fill: { color: "FCE9E7" }, line: { color: "F0B9B3", width: 0.75 }, objectName: "Danger banner" });
  txt(s, "BP high: send her to the PHC today", 0.75, top + 2.58, 3.9, 0.4, { fontSize: 14, bold: true, color: "B3261E", align: "center", valign: "middle" });
  const steps = [
    ["Speak", "Hold the button. Hindi, English, or both."],
    ["Understand", "Speech becomes fields. Nothing is guessed."],
    ["Check", "Danger signs are flagged by fixed rules."],
    ["Confirm", "She hears it read back, then presses Save."],
  ];
  steps.forEach(([h, b], i) => {
    const y = top + i * 0.82;
    card(s, 5.1, y, 4.4, 0.7, `Step card ${i + 1}`);
    s.addShape(pres.ShapeType.ellipse, { x: 5.3, y: y + 0.15, w: 0.4, h: 0.4, fill: { color: C.accent1 }, line: { color: C.accent1, width: 0 }, objectName: `Step number ${i + 1}` });
    txt(s, String(i + 1), 5.3, y + 0.15, 0.4, 0.4, { fontSize: 14, bold: true, color: C.background1, align: "center", valign: "middle" });
    txt(s, h, 5.9, y + 0.06, 3.4, 0.28, { fontSize: 16, bold: true, color: C.accent1 });
    txt(s, b, 5.9, y + 0.36, 3.45, 0.28, { fontSize: 14 });
  });
  s.addNotes("The solution in one sentence: she speaks, the form fills, danger signs are flagged by fixed rules, and the record is read back before she saves.");
}

// ---------- slide 4: who it is for ----------
{
  const s = pres.addSlide({ masterName: "CONTENT" });
  title(s, "Who it is for, and how many");
  const cols = [
    ["THE USER", "ASHA workers", "About 10 lakh", "Visit homes and record each antenatal visit. Low-cost Android phone, little typing in Devanagari, patchy network."],
    ["THE REVIEWER", "ANMs", "About 2 lakh", "Auxiliary nurse midwives at sub-centres and PHCs. They check ASHA records and submit them upward."],
    ["THE BENEFICIARY", "Pregnant women", "9.7 crore", "Antenatal registrations in HMIS between January 2018 and May 2021. Danger signs get caught at the visit."],
  ];
  const w = (9 - 0.4) / 3;
  cols.forEach(([tag, name, num, body], i) => {
    const x = M + i * (w + 0.2);
    card(s, x, 1.35, w, 2.85, `User card ${i + 1}`);
    txt(s, tag, x + 0.25, 1.5, w - 0.5, 0.22, { fontSize: 11, bold: true, color: C.accent3, charSpacing: 1 });
    txt(s, name, x + 0.25, 1.75, w - 0.5, 0.35, { fontSize: 20, bold: true, color: C.accent1 });
    txt(s, num, x + 0.25, 2.15, w - 0.5, 0.5, { fontSize: 26, bold: true, color: C.text1, valign: "middle", fit: "shrink" });
    txt(s, body, x + 0.25, 2.7, w - 0.5, 1.45, { fontSize: 14 });
  });
  card(s, M, 4.35, 9, 0.5, "Start strip", { fill: C.accent4, noLine: true });
  txt(s, [
    { text: "Start with   ", options: { bold: true, color: C.accent1 } },
    { text: "Hindi and English first. Ten more languages await native review.", options: { color: C.text1 } },
  ], 0.75, 4.35, 8.5, 0.5, { valign: "middle" });
  txt(s, "Sources: NHM (June 2024), Rural Health Statistics 2021-22 (rural ANMs), BMC Pregnancy and Childbirth study of HMIS data.", M, 4.92, 9, 0.22, { fontSize: 10, color: C.accent3, objectName: "Sources" });
  s.addNotes("Users: about ten lakh ASHA workers. Reviewers: about two lakh ANMs. Beneficiaries: crores of pregnant women; HMIS recorded 9.7 crore antenatal registrations between January 2018 and May 2021.");
}

// ---------- slide 5: dependencies ----------
{
  const s = pres.addSlide({ masterName: "CONTENT" });
  title(s, "What it depends on");
  const cx = [0.75, 3.35, 5.85];
  const cw = [2.4, 2.35, 3.65];
  ["Service", "Used for", "If it gets costly or stops"].forEach((t, i) => txt(s, t.toUpperCase(), cx[i], 1.25, cw[i], 0.22, { fontSize: 11, bold: true, color: C.accent3, charSpacing: 1 }));
  const rows = [
    ["Speech service (Gnani)", "Voice to text, and spoken replies.", "Chrome speech or typing take over. Cost per visit is measured in the pilot."],
    ["AI model (Google Gemini), optional", "Other Indian languages, names in English.", "Built-in rules handle Hindi and English. Over its free limit, the app falls back."],
    ["Phone and browser", "Android phone with Chrome and data.", "Typed entry works in any browser."],
    ["Hosting (Vercel)", "Serves the app and holds the keys.", "The code is open on GitHub and can move to any host."],
  ];
  rows.forEach(([a, b, c], i) => {
    const y = 1.52 + i * 0.84;
    card(s, M, y, 9, 0.76, `Dependency row ${i + 1}`);
    txt(s, a, cx[0], y, cw[0], 0.76, { fontSize: 16, bold: true, color: C.accent1, valign: "middle" });
    txt(s, b, cx[1], y, cw[1], 0.76, { fontSize: 14, valign: "middle" });
    txt(s, c, cx[2], y, cw[2], 0.76, { fontSize: 14, valign: "middle" });
  });
  txt(s, [
    { text: "With no keys at all ", options: { bold: true, color: C.accent1 } },
    { text: "the app still runs on built-in rules and typing. Not yet done: real-phone Hindi test, native review of translations.", options: { color: C.text1 } },
  ], M, 4.92, 9, 0.22, { fontSize: 11 });
  s.addNotes("Each paid or external service has a fallback. The AI model is optional. Speech can fall back to Chrome or typing. Cost per visit is measured in the pilot before scaling.");
}

// ---------- slide 6: launch plan ----------
{
  const s = pres.addSlide({ masterName: "CONTENT" });
  title(s, "Launch plan: reach, then grow");
  const phases = [
    ["PHASE 1", "Pilot", "One block, 50 ASHAs, three months. We would approach the block health officer and ANMs, and run one training at the PHC."],
    ["PHASE 2", "District", "If the pilot works: pilot ASHAs help train peers, and results go to the district health officer. Then newborn and immunisation visits."],
    ["PHASE 3", "State", "Connect to the state's RCH records so nothing is typed twice. Add languages after native review."],
  ];
  const w = (9 - 0.4) / 3;
  phases.forEach(([tag, name, body], i) => {
    const x = M + i * (w + 0.2);
    card(s, x, 1.3, w, 2.2, `Phase card ${i + 1}`);
    txt(s, tag, x + 0.25, 1.43, w - 0.5, 0.22, { fontSize: 11, bold: true, color: C.accent3, charSpacing: 1 });
    txt(s, name, x + 0.25, 1.68, w - 0.5, 0.35, { fontSize: 20, bold: true, color: C.accent1 });
    txt(s, body, x + 0.25, 2.1, w - 0.5, 1.35, { fontSize: 14 });
  });
  txt(s, "Pilot targets, with cost per visit measured", M, 3.65, 6, 0.25, { fontSize: 14, bold: true, color: C.accent3 });
  const targets = [
    ["90%", "visits entered the same day"],
    ["95%", "fields match ANM checks"],
    ["Half", "the time on records"],
  ];
  targets.forEach(([n, l], i) => {
    const x = M + i * (w + 0.2);
    card(s, x, 3.95, w, 0.95, `Target card ${i + 1}`, { fill: C.accent4, noLine: true });
    txt(s, n, x + 0.25, 3.95, 1.15, 0.95, { fontSize: 30, bold: true, color: C.accent1, valign: "middle", fit: "shrink" });
    txt(s, l, x + 1.4, 3.95, w - 1.55, 0.95, { fontSize: 14, valign: "middle" });
  });
  const links = [REPO && `Code: ${REPO}`, LIVE_LINK && `Live: ${LIVE_LINK}`].filter(Boolean).join("     ");
  txt(s, links, 4.9, 5.22, 4.0, 0.25, { fontSize: 10, color: C.accent3, align: "right", valign: "middle", objectName: "Links" });
  s.addNotes("First users: we would approach one block through the block health officer and ANMs, and train in one session at the PHC. Growth, if the pilot works: pilot ASHAs help train peers, results go to the district officer, then state integration.");
}

(async () => {
  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("Wrote", OUT);
})();
