import {
  HB_DONE_WORDS,
  HB_KEYWORDS,
  IFA_KEYWORDS,
  IFA_PHRASES,
  MONTH_WORDS,
  GENERIC_NAME_WORDS,
  NAME_FILLERS,
  NAME_INTRODUCERS,
  NAME_LINK_WORDS,
  NAME_STOP_WORDS,
  NAME_SUFFIX_FILLERS,
  NO_WORDS,
  ORDINAL_STEMS,
  SYMPTOM_PHRASES,
  TT_KEYWORDS,
  TT_PHRASES,
  WARD_FILLER,
  WARD_WORDS,
  YES_WORDS,
  CANCEL_WORDS,
  CONCERN_PHRASES,
  REPEAT_WORDS,
} from '../data/glossary'
import { wordsToDigits } from '../data/numbers'
import { validAge, validBp, validGravida, validHb, validMobile, validMonth, validPara, validPulse, validHeight, validWeight } from '../domain/schema'
import type { Asking, Extracted, Symptom } from '../domain/types'
import { repairTranscript } from './repair'
import { findSymptoms, NEGATIONS } from './symptoms'
import { N, escapeRe, hasAny, noCommas, normalizeText, windowAround } from './text'

export interface ParseOptions {
  /** the field the app just asked about, so a bare "120 by 80" or "nahi" lands in the right place */
  expected?: Asking
  /** true while the woman has not been matched yet, so leading words may be a name */
  allowName?: boolean
}

const BP_SEPARATORS = N(['by', 'bye', 'bai', 'bay', 'bata', 'baata', 'bte', 'over', 'upon', 'on', 'बाई', 'बाय', 'बटा', 'बाइ', 'बटे', 'ओवर'])
const BP_KEYWORDS = N(['bp', 'b p', 'बीपी', 'बी पी', 'blood pressure', 'ब्लड प्रेशर'])
const WEIGHT_UNITS = N(['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'किलो', 'केजी'])
const WEIGHT_KEYWORDS = N(['weight', 'wajan', 'vajan', 'वजन'])
const HEIGHT_KEYWORDS = N(['height', 'hight', 'lambai', 'lambaai', 'kad', 'लंबाई', 'लम्बाई', 'कद'])
const CM_UNITS = N(['cm', 'cms', 'centimeter', 'centimeters', 'centimetre', 'centimetres', 'सेमी', 'सेंटीमीटर'])
const FEET_UNITS = N(['feet', 'foot', 'ft', 'फीट', 'फुट'])
const INCH_UNITS = N(['inch', 'inches', 'इंच'])
/** Words that name some other measurement: a reply with these is not a bare answer to the question asked. */
const otherFieldWords = () => [...HEIGHT_KEYWORDS, ...CM_UNITS, ...FEET_UNITS, ...INCH_UNITS, ...WEIGHT_KEYWORDS, ...WEIGHT_UNITS, ...BP_KEYWORDS, ...AGE_WORDS, ...PULSE_WORDS]
const AGE_WORDS = N(['age', 'umra', 'umar', 'aayu', 'उम्र', 'उमर', 'आयु'])
const PULSE_WORDS = N(['pulse', 'nabz', 'nabj', 'heart rate', 'dhadkan', 'नब्ज', 'नब्ज़', 'धड़कन', 'नाड़ी'])
const LINK_WORDS = N(['is', 'hai', 'tha', 'was', 'है', 'था'])
const CAESAREAN_WORDS = N(['caesarean', 'c section', 'csection', 'सिजेरियन', 'सीजेरियन', 'सिज़ेरियन', 'ऑपरेशन से'])
const PREGNANCY_WORDS = N(['pregnancy', 'pregnancies', 'garbhavastha', 'garbh', 'गर्भावस्था', 'गर्भ'])
const CHILD_WORDS = N(['child', 'children', 'baby', 'babies', 'bachcha', 'bachche', 'बच्चा', 'बच्चे'])
const YEAR_WORDS = N(['saal', 'sal', 'years', 'year', 'yrs', 'yr', 'varsh', 'साल', 'वर्ष'])
const URINE_WORDS = N(['urine', 'peshab', 'mutra', 'पेशाब', 'मूत्र', 'यूरिन'])
const ALBUMIN_WORDS = N(['albumin', 'protein', 'albumen', 'एल्ब्यूमिन', 'प्रोटीन'])
const SUGAR_WORDS = N(['sugar', 'glucose', 'शुगर', 'चीनी'])
const NORMAL_WORDS = N(['normal', 'theek', 'thik', 'sahi', 'clear', 'नॉर्मल', 'सामान्य', 'ठीक', 'सही'])
const NOT_DONE_WORDS = N(['not done', 'nahi hui', 'nahi hua', 'nahi kiya', 'नहीं हुई', 'नहीं हुआ', 'नहीं की'])
const CALCIUM_WORDS = N(['calcium', 'kailshiyam', 'कैल्शियम', 'कैल्सियम'])
const FETAL_REDUCED = N(['bachcha kam hil*', 'baby moving less', 'less movement', 'reduced movement', 'hilta nahi', 'बच्चा कम हिल*', 'हिलता नहीं'])
const FETAL_FELT = N(['bachcha hil raha', 'baby is moving', 'moving well', 'movement felt', 'movement hai', 'बच्चा हिल रहा', 'हरकत हो रही'])
const DELIVERY_WORDS = N(['delivery', 'prasav', 'prasaw', 'janam', 'डिलीवरी', 'प्रसव'])
const DELIVERY_PLACES: Array<[import('../domain/types').DeliveryPlace, string[]]> = [
  ['govt_hospital', N(['sarkari aspatal', 'government hospital', 'govt hospital', 'district hospital', 'jila aspatal', 'सरकारी अस्पताल', 'जिला अस्पताल'])],
  ['phc_chc', N(['phc', 'chc', 'health centre', 'health center', 'swasthya kendra', 'पीएचसी', 'सीएचसी', 'स्वास्थ्य केंद्र'])],
  ['private', N(['private', 'nijee', 'nijji', 'निजी', 'प्राइवेट'])],
  ['home', N(['ghar par', 'ghar me', 'ghar mein', 'at home', 'home delivery', 'घर पर', 'घर में'])],
]
const NOTE_KEYWORDS = N(['note', 'notes', 'नोट'])

const alt = (xs: string[]) => xs.map((x) => escapeRe(x).replace(/ /g, ' ')).join('|')
const SEP_RE = alt(BP_SEPARATORS)
const BP_KW_RE = alt(BP_KEYWORDS)
const WARD_RE = alt(WARD_WORDS)
const WARD_FILL_RE = alt(WARD_FILLER)
const MONTH_STEM_RE = '(?:mahin\\S*|month\\S*|maah|महीन\\S*|माह)'
const WEIGHT_UNIT_RE = alt(WEIGHT_UNITS)
const WEIGHT_KW_RE = alt(WEIGHT_KEYWORDS)

/** First words of symptom phrases: a spoken name must not start with one of these. */
const SYMPTOM_FIRST_WORDS = new Set(
  [...SYMPTOM_PHRASES.flatMap(([, ps]) => ps), ...CONCERN_PHRASES].map((p) => p.replace(/\*$/, '').split(' ')[0]),
)
const NOT_A_NAME_WORDS = [...YES_WORDS, ...NO_WORDS, ...REPEAT_WORDS, ...CANCEL_WORDS]

function toTitle(s: string): string {
  return /[a-z]/.test(s) ? s.replace(/\b[a-z]/g, (c) => c.toUpperCase()) : s
}

function ordinalValue(tok: string): number | null {
  for (const [stem, v] of ORDINAL_STEMS) {
    if (stem.length >= 4 || /\d/.test(stem)) {
      if (tok.startsWith(stem)) return v
    }
  }
  return null
}

/** A name made only of words like "patient" or "name" is no name at all. */
export function isGenericName(name: string): boolean {
  const words = normalizeText(name).split(' ').filter(Boolean)
  return words.length === 0 || words.every((w) => GENERIC_NAME_WORDS.has(w))
}

function extractName(text: string): string | null {
  const tokens = text.split(' ')
  let i = 0
  // "patient ka naam Sita hai", "the name is Sita": the name is what follows the word for "name"
  const intro = tokens.slice(0, 8).findIndex((tok) => NAME_INTRODUCERS.has(tok))
  if (intro >= 0) {
    i = intro + 1
    while (i < tokens.length && (NAME_LINK_WORDS.has(tokens[i]) || tokens[i] === ',')) i++
  } else {
    while (i < tokens.length && (NAME_FILLERS.has(tokens[i]) || tokens[i] === ',')) i++
  }
  const picked: string[] = []
  for (; i < tokens.length && picked.length < 4; i++) {
    const tok = tokens[i]
    if (
      tok === ',' ||
      /\d/.test(tok) ||
      tok === '~' ||
      NAME_STOP_WORDS.has(tok) ||
      WARD_WORDS.includes(tok) ||
      ordinalValue(tok) !== null
    )
      break
    picked.push(tok)
  }
  while (picked.length && NAME_SUFFIX_FILLERS.has(picked[picked.length - 1])) picked.pop()
  if (!picked.length) return null
  if (picked.every((p) => GENERIC_NAME_WORDS.has(p))) return null
  if (SYMPTOM_FIRST_WORDS.has(picked[0])) return null
  if (picked.some((p) => NOT_A_NAME_WORDS.includes(p))) return null
  const joined = picked.join(' ')
  if (hasAny(joined, [...HB_KEYWORDS, ...TT_KEYWORDS, ...IFA_KEYWORDS])) return null
  return toTitle(joined)
}

export function parse(input: string, opts: ParseOptions = {}): Extracted {
  const expected = opts.expected ?? null
  const norm = repairTranscript(normalizeText(input))
  let text = wordsToDigits(norm)
  text = text.replace(/(\d+) (?:point|poin|dashmlav|दशमलव) (\d)/g, '$1.$2')
  text = text.replace(/(?:saade|saadhe|sade|साढे) (\d+)/g, (_, n: string) => String(Number(n) + 0.5))

  const out: Extracted = { confidence: {}, from: 'parser' }
  const conf = out.confidence

  // ---- name (only while the woman is not matched yet)
  if (opts.allowName || expected === 'name' || expected === 'which') {
    const name = extractName(text)
    if (name) {
      out.name = name
      conf.name = 0.7
    }
  }

  let work = text
  const take = (re: RegExp): RegExpMatchArray | null => {
    const m = work.match(re)
    if (m && m.index !== undefined) {
      work = `${work.slice(0, m.index)} ~ ${work.slice(m.index + m[0].length)}`
    }
    return m
  }

  /**
   * May a lone number be taken as the answer to the question just asked? Only when it is the
   * only number left and nothing else she said names another measurement. Otherwise
   * "height 5 2, weight 98" asked for Hb would invent an Hb of 5.
   */
  type Own = 'hb' | 'tt' | 'ifa' | 'month'
  /** Does what is left of her answer talk about some other field or a symptom? */
  const aboutOther = (own: Own) => {
    const flat = noCommas(work)
    const words = [...otherFieldWords(), ...(own === 'hb' ? [] : HB_KEYWORDS), ...(own === 'tt' ? [] : TT_KEYWORDS), ...(own === 'ifa' ? [] : IFA_KEYWORDS)]
    return hasAny(flat, words) || SYMPTOM_PHRASES.some(([, ps]) => hasAny(flat, ps))
  }
  const loneAnswer = (own: Own) => {
    const flat = noCommas(work)
    const nums = flat.match(/(?<![\d.])\d+(?:\.\d)?(?![\d.])/g) ?? []
    return nums.length === 1 && !aboutOther(own) && out.weightKg == null && out.heightCm == null && out.bpSystolic == null
  }

  // ---- ward
  const wardM = take(new RegExp(`(?<=^| )(?:${WARD_RE}) (?:(?:${WARD_FILL_RE}) )?(\\d{1,2})(?= |$)`))
  if (wardM) out.ward = Number(wardM[1])

  // ---- BP
  let bp: [number, number] | null = null
  let bpConf = 0.9
  const bpM =
    take(new RegExp(`(?<![\\d.])(\\d{2,3}) ?(?:/|${SEP_RE}) ?(\\d{2,3})(?![\\d.])`)) ??
    take(new RegExp(`(?<=^| )(?:${BP_KW_RE})(?: (?:is|hai|tha|hua|है|था|हुआ))? (\\d{2,3}) (\\d{2,3})(?![\\d.])`))
  if (bpM) bp = [Number(bpM[1]), Number(bpM[2])]
  if (!bp && expected === 'bp') {
    const m = take(/(?<![\d.])(\d{2,3}) (\d{2,3})(?![\d.])/)
    if (m) {
      bp = [Number(m[1]), Number(m[2])]
      bpConf = 0.8
    }
  }
  if (bp && validBp(bp[0], bp[1])) {
    out.bpSystolic = bp[0]
    out.bpDiastolic = bp[1]
    conf.bp = bpConf
  }

  // ---- height (before weight, so its number is not read as anything else)
  const ftM = take(new RegExp(`(?<![\\d.])([4-6]) ?(?:${alt(FEET_UNITS)})(?: (\\d{1,2}) ?(?:${alt(INCH_UNITS)})?)?(?= |$)`))
  const cmM =
    ftM ??
    take(new RegExp(`(?<![\\d.])(\\d{3}) ?(?:${alt(CM_UNITS)})(?= |$)`)) ??
    take(new RegExp(`(?<=^| )(?:${alt(HEIGHT_KEYWORDS)})(?: [^\\s\\d,~]+){0,2} (\\d{3})(?= |$)`))
  if (cmM) {
    const inches = ftM && ftM[2] ? Number(ftM[2]) : 0
    const cm = ftM ? Math.round(Number(ftM[1]) * 30.48 + (inches < 12 ? inches : 0) * 2.54) : Number(cmM[1])
    if (validHeight(cm)) {
      out.heightCm = cm
      conf.heightCm = 0.9
    }
  }

  // ---- weight
  const wM =
    take(new RegExp(`(?<![\\d.])(\\d{2,3}(?:\\.\\d)?) ?(?:${WEIGHT_UNIT_RE})(?= |$)`)) ??
    take(new RegExp(`(?<=^| )(?:${WEIGHT_KW_RE})(?: [^\\s\\d,~]+){0,2} (\\d{2,3}(?:\\.\\d)?)(?= |$)`))
  if (wM && validWeight(Number(wM[1]))) {
    out.weightKg = Number(wM[1])
    conf.weightKg = 0.9
  }

  // ---- month of pregnancy
  let month: number | null = null
  let monthConf = 0.9
  const mM =
    take(new RegExp(`(?<![\\d.])([1-9]) (?:${MONTH_STEM_RE})`)) ??
    take(new RegExp(`(?<=^| )${MONTH_STEM_RE} ([1-9])(?![\\d.])`))
  if (mM) month = Number(mM[1])
  if (month === null) {
    const toks = work.split(' ')
    const isMonthWord = (w: string) => hasAny(w, MONTH_WORDS)
    for (let i = 0; i < toks.length; i++) {
      const v = ordinalValue(toks[i])
      if (v === null) continue
      const near = [toks[i - 2], toks[i - 1], toks[i + 1], toks[i + 2]].some((w) => w && isMonthWord(w))
      if (near || expected === 'gestationMonth') {
        month = v
        toks[i] = '~'
        work = toks.join(' ')
        break
      }
    }
  }
  if (month === null && expected === 'gestationMonth' && loneAnswer('month')) {
    const m = work.match(/(?<![\d.])([1-9])(?![\d.])/)
    if (m) {
      month = Number(m[1])
      monthConf = 0.8
    }
  }
  if (month !== null && validMonth(month)) {
    out.gestationMonth = month
    conf.gestationMonth = monthConf
  }

  // ---- Hb
  const hbWin = windowAround(work, HB_KEYWORDS, 2, 5)
  const numRe = /(?:^| )(\d{1,2}(?:\.\d)?)(?= |$)/
  if (hbWin) {
    const num = hbWin.after.match(numRe)
    if (num) {
      out.hb = Number(num[1])
      out.hbTested = true
      conf.hb = 0.9
    } else if (hasAny(hbWin.all, NO_WORDS)) {
      out.hbTested = false
      conf.hbTested = 0.9
    } else if (hasAny(hbWin.all, HB_DONE_WORDS)) {
      out.hbTested = true
      conf.hbTested = 0.9
    }
  } else if (expected === 'hb' || expected === 'hbValue') {
    const flat = noCommas(work)
    const num = loneAnswer('hb') ? flat.match(numRe) : null
    if (num) {
      out.hb = Number(num[1])
      out.hbTested = true
      conf.hb = 0.8
    } else if (expected === 'hb' && !aboutOther('hb') && hasAny(flat, NO_WORDS)) {
      out.hbTested = false
      conf.hbTested = 0.9
    } else if (expected === 'hb' && !aboutOther('hb') && (hasAny(flat, HB_DONE_WORDS) || hasAny(flat, YES_WORDS))) {
      out.hbTested = true
      conf.hbTested = 0.8
    }
  }
  if (out.hb != null && !validHb(out.hb)) {
    // out of range: keep "tested", drop the number so it is asked again
    out.hb = null
  }

  // ---- TT doses
  const ttWin = windowAround(work, TT_KEYWORDS, 3, 6)
  const ttText = ttWin ? ttWin.all : expected === 'ttDoses' && !aboutOther('tt') ? noCommas(work) : null
  if (ttText) {
    for (const [value, phrases] of TT_PHRASES) {
      if (hasAny(ttText, phrases)) {
        out.ttDoses = value
        conf.ttDoses = ttWin ? 0.9 : 0.8
        break
      }
    }
    if (out.ttDoses === undefined && !ttWin && hasAny(ttText, NO_WORDS)) {
      out.ttDoses = '0'
      conf.ttDoses = 0.8
    }
  }

  // ---- IFA / iron tablets
  const ifaWin = windowAround(work, IFA_KEYWORDS, 3, 6)
  const ifaText = ifaWin ? ifaWin.all : expected === 'ifaStatus' && !aboutOther('ifa') ? noCommas(work) : null
  if (ifaText) {
    for (const [value, phrases] of IFA_PHRASES) {
      if (hasAny(ifaText, phrases)) {
        out.ifaStatus = value
        conf.ifaStatus = ifaWin ? 0.9 : 0.8
        break
      }
    }
  }

  // ---- symptoms
  // a symptom that is negated ("no bleeding", "bukhar nahi hai") is not one; commas stay so a negation does not cross a clause
  const found: Symptom[] = findSymptoms(work, SYMPTOM_PHRASES)
  // a worry said in the same breath ("sab theek nahi") is not "no complaints"
  const concern = hasAny(noCommas(work), CONCERN_PHRASES)
  if (concern) out.concern = true
  const real = found.filter((s) => s !== 'none')
  if (real.length) {
    out.symptoms = real
    conf.symptoms = 0.7
  } else if (found.includes('none') && !concern) {
    out.symptoms = ['none']
    conf.symptoms = 0.7
  }

  // ---- pulse
  const pulseM = take(new RegExp(`(?<=^| )(?:${alt(PULSE_WORDS)})(?: (?:${alt(LINK_WORDS)}))? (\\d{2,3})(?= |$)`))
  if (pulseM && validPulse(Number(pulseM[1]))) {
    out.pulse = Number(pulseM[1])
    conf.pulse = 0.85
  }

  // ---- age, mobile number
  const ageM =
    take(new RegExp(`(?<=^| )(?:${alt(AGE_WORDS)})(?: (?:${alt(LINK_WORDS)}))? (\\d{2})(?= |$)`)) ??
    take(new RegExp(`(?<![\\d.])(\\d{2}) (?:${alt(YEAR_WORDS)})(?= |$)`))
  if (ageM && validAge(Number(ageM[1]))) {
    out.age = Number(ageM[1])
    conf.age = 0.85
  }
  const mobileM = take(/(?<![\d.])([6-9]\d{4}) ?(\d{5})(?![\d.])/)
  if (mobileM && validMobile(`${mobileM[1]}${mobileM[2]}`)) {
    out.mobile = `${mobileM[1]}${mobileM[2]}`
    conf.mobile = 0.9
  }

  // ---- history: previous caesarean, number of pregnancies and of children born
  {
    const toks = work.split(' ')
    const at = toks.findIndex((_, i) => CAESAREAN_WORDS.some((w) => w.split(' ').every((p, k) => toks[i + k] === p)))
    if (at >= 0) {
      const before = toks.slice(Math.max(0, at - 4), at)
      out.previousCaesarean = !before.some((w) => NEGATIONS.includes(w)) && !toks.slice(at + 1, at + 3).some((w) => NEGATIONS.includes(w))
      conf.previousCaesarean = 0.8
    }
    for (let i = 1; i < toks.length; i++) {
      if (!PREGNANCY_WORDS.includes(toks[i])) continue
      const v = ordinalValue(toks[i - 1])
      if (v !== null && validGravida(v)) {
        out.gravida = v
        conf.gravida = 0.8
        break
      }
    }
    const kids = work.match(new RegExp(`(?<![\\d.])(\\d) (?:${alt(CHILD_WORDS)})(?= |$)`))
    if (kids && validPara(Number(kids[1]))) {
      out.para = Number(kids[1])
      conf.para = 0.75
    }
  }

  // ---- urine test, calcium, fetal movement, place of delivery
  const urineWin = windowAround(work, URINE_WORDS, 2, 6)
  if (urineWin) {
    const albumin = hasAny(urineWin.all, ALBUMIN_WORDS)
    const sugar = hasAny(urineWin.all, SUGAR_WORDS)
    if (hasAny(urineWin.all, NOT_DONE_WORDS) || (hasAny(urineWin.all, NO_WORDS) && !albumin && !sugar)) out.urineTest = 'not_done'
    else if (albumin && sugar) out.urineTest = 'both'
    else if (albumin) out.urineTest = 'albumin'
    else if (sugar) out.urineTest = 'sugar'
    else if (hasAny(urineWin.all, NORMAL_WORDS)) out.urineTest = 'normal'
    if (out.urineTest) conf.urineTest = 0.85
  }
  const calciumWin = windowAround(work, CALCIUM_WORDS, 2, 5)
  if (calciumWin) {
    out.calciumGiven = !hasAny(calciumWin.all, NO_WORDS)
    conf.calciumGiven = 0.85
  }
  const flatNow = noCommas(work)
  if (hasAny(flatNow, FETAL_REDUCED)) {
    out.fetalMovement = 'reduced'
    conf.fetalMovement = 0.8
  } else if (hasAny(flatNow, FETAL_FELT)) {
    out.fetalMovement = 'felt'
    conf.fetalMovement = 0.8
  }
  if (hasAny(flatNow, DELIVERY_WORDS)) {
    const place = DELIVERY_PLACES.find(([, words]) => hasAny(flatNow, words))
    if (place) {
      out.placeOfDelivery = place[0]
      conf.placeOfDelivery = 0.8
    }
  }

  // ---- free note: everything after "note"
  const noteM = text.match(new RegExp(`(?<=^| )(?:${alt(NOTE_KEYWORDS)}) (.+)$`))
  if (noteM) out.notes = noteM[1].replace(/ , /g, ', ')

  return out
}

/** True when the extraction carries any visit field (name and ward do not count). */
export function hasVisitFields(ex: Extracted): boolean {
  return (
    ex.gestationMonth != null ||
    ex.bpSystolic != null ||
    ex.hbTested != null ||
    ex.hb != null ||
    ex.ttDoses != null ||
    ex.ifaStatus != null ||
    ex.weightKg != null ||
    ex.heightCm != null ||
    (ex.symptoms?.length ?? 0) > 0 ||
    !!ex.notes ||
    // everything else the extractors can return about the woman or the visit
    ex.age != null ||
    ex.husbandName != null ||
    ex.mobile != null ||
    ex.lmpDate != null ||
    ex.gravida != null ||
    ex.para != null ||
    ex.previousCaesarean != null ||
    ex.pulse != null ||
    ex.urineTest != null ||
    ex.calciumGiven != null ||
    ex.fetalMovement != null ||
    ex.placeOfDelivery != null ||
    ex.transportArranged != null ||
    ex.benefitRegistered != null ||
    (ex.counselling?.length ?? 0) > 0 ||
    ex.referredTo != null ||
    ex.nextVisitDate != null
  )
}
